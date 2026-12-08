import { Body, Controller, Get, HttpCode, Post, Res } from "@nestjs/common";
import { OfficerLoginInput, OtpRequestInput, OtpVerifyInput, SESSION_COOKIE, SignupInput,
  type OtpRequestResponse, type MeDto, type SignupResponse } from "@kya/shared";
import type { Response } from "express";
import { CurrentUser, Public, SESSION_TTL_SECONDS, type SessionUser } from "../common/auth";
import { env } from "../common/env";
import { parse } from "../common/errors";
import { AuthService } from "./auth.service";

function setSession(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
}

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("auth/farmer/signup")
  @HttpCode(201)
  signup(@Body() body: unknown): Promise<SignupResponse> {
    return this.auth.signup(parse(SignupInput, body));
  }

  @Public()
  @Post("auth/farmer/otp")
  @HttpCode(200)
  async otp(@Body() body: unknown): Promise<OtpRequestResponse> {
    const mobileMasked = await this.auth.requestOtp(parse(OtpRequestInput, body).aadhaar);
    return { sent: true, demoOtp: env().DEMO_OTP, mobileMasked };
  }

  @Public()
  @Post("auth/farmer/verify")
  @HttpCode(204)
  async verify(@Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<void> {
    setSession(res, await this.auth.verifyOtp(parse(OtpVerifyInput, body)));
  }

  @Public()
  @Post("auth/officer/login")
  @HttpCode(204)
  async officerLogin(@Body() body: unknown, @Res({ passthrough: true }) res: Response): Promise<void> {
    setSession(res, await this.auth.officerLogin(parse(OfficerLoginInput, body)));
  }

  @Public()
  @Post("auth/logout")
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(SESSION_COOKIE, { path: "/" });
  }

  @Get("me")
  me(@CurrentUser() user: SessionUser): Promise<MeDto> {
    return this.auth.me(user.sub);
  }
}
