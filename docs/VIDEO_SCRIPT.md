# Video walkthrough script (4–5 minutes)

Record in a desktop browser with a phone-sized window ready (Chrome DevTools device mode, 360 px) for the inspection part. Keep the UI in Marathi; switch to English once to show the toggle. Logins are in the README.

---

**0:00 – 0:30 · The problem**

> "This is Krishi Yantra Anudan, a Marathi workflow tool for the MahaDBT farm machinery subsidy in Maharashtra. A farmer buying a rotavator or power tiller gets 40 to 50 percent back. The file goes back and forth between the farmer and the village agriculture officer, the सहाय्यक कृषी अधिकारी, three times: document scrutiny, spot inspection and payment. Today that's done by reading scans by hand, writing short remarks, and working the subsidy out on paper. I built the tool I'd want that officer to have, for Purandar taluka in Pune district."

*Show the login page. Click EN, then मराठी. "Marathi by default; English for reviewers."*

**0:30 – 1:15 · Farmer applies**

*Log in as the demo farmer (Aadhaar 2345 6700 0019, OTP 123456). Point at "OTP sent to XXXXXXXX01".*

> "The farmer logs in with their Aadhaar number and an OTP, not a system ID they would have to remember. A mistyped number is caught on screen by the Aadhaar checksum. Name, land and category come from their profile, which stands in for AgriStack."

*Click नवीन अर्ज करा. Pick कृषी यंत्र / अवजारे → ट्रॅक्टरचलित अवजारे → 2WD → 35-40 HP → जमीन मशागत → रोटाव्हेटर (६ फूट).*

> "These are the seven fields of the real MahaDBT form, as cascading selects. The indicative subsidy updates live: 50 percent, because she is a woman and a small farmer, capped at the ceiling."

*Tick the declaration and submit. Show "आपली निवड झाली आहे", the application number (KYA-2026-…) with "अधिकाऱ्यांशी बोलताना हा क्रमांक सांगा", and the 10-day countdown. Open the history: अर्ज सादर, शुल्क भरले, निवड झाली.*

> "The application number is the one reference the farmer and the officer share. On the phone, the officer finds the file by that number, the farmer's name or mobile."

*Upload the quotation and test report from /samples (use the camera on a phone if recording one). Show the progress bar, the compressed size and "कागदपत्रे सादर करा".*

**1:15 – 2:30 · Officer, step 1 with AI**

*Log in as officer.saswad.*

> "The officer's queue shows every file waiting on them, by step, with counts. Flagged files come first, and each row says why: पुन्हा सादर means resubmitted, उशीर means past the 7-day target, AI: समस्या means the AI found a problem."

*Open Ramesh Jagtap's rotavator file (पुन्हा सादर, उशीर).*

> "On open, Claude reads the quotation, test report and RC. It checks them against the application, the tested-model list and the approved institutes."

*Wait for the panel. Point at the ❌ row.*

> "It caught that the test report is for model RV-6X but the quotation is RV-6. The officer missed that the first time. It suggests sending back only the test report, with the reason already drafted in simple Marathi."

*Click शेतकऱ्याकडे परत पाठवा. Edit one word of the drafted reason. Send.*

> "The officer always decides. The AI text is just an editable draft. The history now records that the AI suggestion was edited: बदलली."

**2:30 – 3:00 · Farmer fixes, officer forwards**

*Log in as Ramesh (Aadhaar 2345 6700 0026).*

> "Ramesh sees exactly what's wrong, and only the test report is marked बदला. He can't resubmit until it's replaced."

*Upload test-report-rv6.png from /samples and click पुन्हा सादर करा. Log back in as the officer, open the file: a fresh AI check, all ✅. Click पुढे पाठवा · पूर्वसंमती.*

> "Pre-sanction issued with the indicative subsidy and a 30-day validity. The farmer gets a printable letter."

*As Ramesh, show the pre-sanction letter and upload invoice-ramesh-rv6.png.*

**3:00 – 4:00 · Spot inspection on a phone**

*Switch to the 360 px phone view. As the officer, open the file and go to मोका तपासणी.*

> "This screen is built for the field. Claude has already compared the invoice with the quotation: same model and dealer, and the amount is ₹98,200 against ₹96,500 quoted. The date checks against the pre-sanction are done in code, not AI."

*Take or attach a photo; show the GPS coordinates. Answer the five होय / नाही items, enter the serial number, tap the mic and say a short note in Marathi. Click AI अहवाल तयार करा.*

> "The officer's informal notes become the formal inspection report, in Marathi and editable. Forward stays disabled until there's a geo-tagged photo, every checklist item is answered, and the serial and report are filled in."

*Forward.*

**4:00 – 4:40 · Payment and history**

> "At the last step, the amount is calculated by code, never by AI: 50 percent of ₹98,200 is ₹49,100, capped at the ₹42,000 ceiling. Claude summarises the whole file and lists anything unresolved."

*Approve. Show the farmer's card turning green: अनुदान वितरित ₹42,000. Open the full history as the officer: every step, actor, time and reason, plus the AI events and what the officer did with each.*

**4:40 – 5:00 · Close**

> "Every number I'd measure in a pilot comes from this event log: days per step, send-backs per file, lapsed pre-sanctions, files per officer per week, and how often officers use, edit or ignore the AI. The plan is one taluka for four weeks, compared with last season's MahaDBT timestamps. Thanks for watching."
