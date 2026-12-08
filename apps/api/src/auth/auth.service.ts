import { Injectable } from "@nestjs/common";
import { DISTRICT, maskAadhaar, maskMobile, TALUKA, VILLAGES, type MeDto, type OfficerLoginInput, type OtpVerifyInput, type SignupInput, type SignupResponse, type LandParcel } from "@kya/shared";
import bcrypt from "bcryptjs";
import { randomInt } from "node:crypto";
import { env } from "../common/env";
import { AppError } from "../common/errors";
import { PrismaService } from "../common/prisma.service";
import { signSession } from "../common/auth";
import { aadhaarHash, aadhaarLast4 } from "../common/aadhaar";

const OTP_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

@Injectable()
export class AuthService {
  /** Failed-attempt counter per Aadhaar hash (per instance; demo OTP only). */
  private readonly attempts = new Map<string, { count: number; since: number }>();

  constructor(private readonly prisma: PrismaService) {}

  /** One account per Aadhaar number (and per mobile). */
  async signup(input: SignupInput): Promise<SignupResponse> {
    const hash = aadhaarHash(input.aadhaar);
    if (await this.prisma.farmerProfile.findUnique({ where: { aadhaarHash: hash } })) throw new AppError(409, "auth.aadhaarTaken");
    const taken = await this.prisma.farmerProfile.findUnique({ where: { mobile: input.mobile } });
    if (taken) throw new AppError(409, "auth.mobileTaken");
    if (!VILLAGES.some((v) => v.code === input.village)) throw new AppError(400, "validation.invalid");
    for (let attempt = 0; attempt < 5; attempt++) {
      const farmerId = `27${String(randomInt(0, 1_000_000_000)).padStart(9, "0")}`;
      const exists = await this.prisma.farmerProfile.findUnique({ where: { farmerId } });
      if (exists) continue;
      await this.prisma.user.create({
        data: {
          role: "FARMER",
          farmer: {
            create: {
              farmerId,
              aadhaarHash: hash,
              aadhaarLast4: aadhaarLast4(input.aadhaar),
              name: input.name,
              mobile: input.mobile,
              gender: input.gender,
              category: input.category,
              isSmallMarginal: input.isSmallMarginal,
              ownsTractor: input.ownsTractor,
              village: input.village,
              taluka: TALUKA.code,
              district: DISTRICT.code,
              bankMasked: `XXXXXXXX${String(randomInt(1000, 10000))}`,
              landParcels: input.landParcels,
            },
          },
        },
      });
      return { registered: true };
    }
    throw new AppError(500, "common.internal");
  }

  /** Returns the masked Aadhaar-linked mobile the OTP "went" to. */
  async requestOtp(aadhaar: string): Promise<string> {
    const f = await this.prisma.farmerProfile.findUnique({ where: { aadhaarHash: aadhaarHash(aadhaar) } });
    if (!f) throw new AppError(404, "auth.farmerNotFound");
    // No SMS in the demo: the OTP is DEMO_OTP (shown on the login screen).
    return maskMobile(f.mobile);
  }

  async verifyOtp(input: OtpVerifyInput): Promise<string> {
    const now = Date.now();
    const key = aadhaarHash(input.aadhaar);
    const a = this.attempts.get(key);
    if (a && now - a.since < OTP_WINDOW_MS && a.count >= OTP_MAX_ATTEMPTS) throw new AppError(429, "auth.otpRateLimited");
    const f = await this.prisma.farmerProfile.findUnique({ where: { aadhaarHash: key } });
    if (!f) throw new AppError(404, "auth.farmerNotFound");
    if (input.otp !== env().DEMO_OTP) {
      const fresh = !a || now - a.since >= OTP_WINDOW_MS;
      this.attempts.set(key, fresh ? { count: 1, since: now } : { count: a.count + 1, since: a.since });
      throw new AppError(401, "auth.otpInvalid");
    }
    this.attempts.delete(key);
    return signSession({ sub: f.userId, role: "FARMER" });
  }

  async officerLogin(input: OfficerLoginInput): Promise<string> {
    const o = await this.prisma.officerProfile.findUnique({ where: { loginId: input.loginId } });
    // Compare against a dummy hash when the user is unknown, so timing does not reveal valid IDs.
    const hash = o?.passwordHash ?? "$2a$10$CwTycUXWue0Thq9StjUM0uJ8.3s0n6uY7fJ6n6rW7m8zv6U8YyX9K";
    const ok = await bcrypt.compare(input.password, hash);
    if (!o || !ok) throw new AppError(401, "auth.invalid");
    return signSession({ sub: o.userId, role: "OFFICER" });
  }

  async me(userId: string): Promise<MeDto> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, include: { farmer: true, officer: true } });
    if (!u) throw new AppError(401, "auth.sessionExpired");
    if (u.role === "FARMER" && u.farmer) {
      const f = u.farmer;
      const parcels = f.landParcels as unknown as LandParcel[];
      return {
        role: "FARMER",
        userId: u.id,
        name: f.name,
        farmerId: f.farmerId,
        farmer: {
          farmerId: f.farmerId,
          aadhaarMasked: maskAadhaar(f.aadhaarLast4),
          name: f.name,
          mobile: f.mobile,
          gender: f.gender as "F" | "M" | "O",
          category: f.category,
          isSmallMarginal: f.isSmallMarginal,
          ownsTractor: f.ownsTractor,
          village: f.village,
          taluka: f.taluka,
          district: f.district,
          bankMasked: f.bankMasked,
          landParcels: parcels,
          totalAreaHa: Math.round(parcels.reduce((s, p) => s + p.areaHa, 0) * 100) / 100,
        },
      };
    }
    if (u.role === "OFFICER" && u.officer) {
      const o = u.officer;
      return {
        role: "OFFICER",
        userId: u.id,
        name: o.name,
        officer: { loginId: o.loginId, designationMr: o.designationMr, designationEn: o.designationEn, circleMr: o.circleMr, circleEn: o.circleEn, villages: o.villages },
      };
    }
    throw new AppError(401, "auth.sessionExpired");
  }
}
