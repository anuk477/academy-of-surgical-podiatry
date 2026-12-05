// Public copy from the December 2026 founding-edition website booklet.
export const academy = {
  title: "Academy of Surgical Podiatry",
  headline: "Advancing excellence in surgical podiatry",
  strapline: "Education | Research | Professional Development",
  welcome: [
    "The Academy of Surgical Podiatry (ASP) is an independent professional membership and educational organisation being established to advance surgical podiatry through education, clinical development, research, scholarship and multidisciplinary collaboration.",
    "We bring together podiatrists, doctors, nurses, physiotherapists, Operating Department Practitioners (ODPs), other allied health professionals, Foot Health Practitioners (FHPs), academics and researchers with a shared interest in foot and ankle healthcare.",
  ],
  pillars: [
    { title: "Education & CPD", text: "Relevant learning and responsible clinical development.", href: "/education" },
    { title: "Membership", text: "Recognition of professional achievement and contribution.", href: "/membership" },
    { title: "Research & scholarship", text: "Evidence-informed practice and academic collaboration.", href: "/research" },
    { title: "Multidisciplinary collaboration", text: "Shared expertise, mentorship and future educational opportunities.", href: "/faculty" },
  ],
  grades: [
    { name: "Affiliate", postNominal: "AfASP", text: "Open to Foot Health Practitioners (FHPs), podiatrists, doctors, physiotherapists, nurses, Operating Department Practitioners (ODPs), radiographers, other allied health professionals, academics, researchers and relevant healthcare students. No surgical qualification is required." },
    { name: "Associate", postNominal: "AASP", text: "For those developing relevant knowledge through structured CPD, postgraduate education or equivalent evidence, including early-career healthcare professionals." },
    { name: "Member", postNominal: "MASP", text: "For substantive achievement through relevant clinical education, surgical training, research, teaching or an experienced practitioner portfolio. Medical routes include core surgical and internal medicine trainees, specialty trainees, specialty doctors and GPs. Specialist physiotherapists, nurses, ODPs and radiographers may also apply, subject to verified credentials and relevant achievement." },
    { name: "Fellow", postNominal: "FASP", text: "A selective distinction recognising advanced professional standing and sustained, substantial contribution. Consultants, consultant physiotherapists, consultant nurses, senior theatre nurses, advanced ODPs, senior academics and equivalent professionals may apply. Normally two independent indicators are required; seniority alone does not confer Fellowship." },
  ],
  pathway: "Affiliate (AfASP) | Associate (AASP) | Member (MASP) | Fellow (FASP). Direct entry to the appropriate grade is proposed, subject to eligibility and assessment.",
  join: "Register your interest in membership, education, research or contributing to our proposed faculty.",
  regulatory: "ASP is not a statutory regulator. Membership, Fellowship, post-nominals and educational activities do not confer HCPC registration or annotation, GMC specialist registration, a licence to practise or an independent extension of clinical scope. ASP does not claim HCPC approval of its courses or a surgical training programme.",
};
export const navigation = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/membership", label: "Membership" },
  { href: "/education", label: "Education & CPD" },
  { href: "/research", label: "Research" },
  { href: "/faculty", label: "Faculty" },
  { href: "/governance", label: "Governance" },
  { href: "/contact", label: "Contact" },
];
export const pages = {
  "/about": {
    title: "About the Academy", eyebrow: "OUR PURPOSE. OUR COMMUNITY.",
    sections: [
      { title: "Our vision", paragraphs: ["To advance surgical podiatry through education, scholarship, collaboration and professional excellence."] },
      { title: "Our mission", paragraphs: ["To support accessible, relevant learning and recognise meaningful professional contributions through transparent membership criteria."] },
      { title: "Our objectives", items: [
        "Promote evidence-informed practice and continuing professional development.",
        "Encourage research, clinical audit and academic scholarship.",
        "Foster multidisciplinary collaboration and professional mentorship.",
        "Recognise achievement through transparent membership and Fellowship pathways.",
        "Uphold patient safety, professional integrity and responsible clinical practice.",
      ] },
      { title: "Welcome from the founder", quote: "The Academy is being established to create an inclusive professional community in which colleagues can share knowledge, develop skills responsibly and contribute to the quality of patient care. Our ambition is to support development from early learning to advanced scholarship, bringing together expertise from across healthcare.", attribution: "Joseph Olivelle | Founder, Academy of Surgical Podiatry" },
    ],
    cta: { label: "Explore our membership pathways", href: "/membership" },
  },
  "/membership": {
    title: "Membership and Fellowship", eyebrow: "RECOGNISING DEVELOPMENT & CONTRIBUTION",
    intro: ["Four grades recognise different stages of professional development and contribution. Applicants may apply directly to the grade for which they meet the criteria."],
    sections: [
      { title: "Application and renewal", paragraphs: ["Choose a grade, submit evidence and declarations, and undergo the relevant assessment. Decisions are communicated in writing, with a review or appeal route. Membership is normally renewed annually. Fees and application opening dates will be announced."] },
    ],
    cta: { label: "Register membership interest", href: "/contact?interest=membership#interest" },
  },
  "/education": {
    title: "Education & CPD", eyebrow: "KNOWLEDGE. SKILL. RESPONSIBLE DEVELOPMENT.",
    intro: ["Our proposed educational programme supports relevant professional development in surgical podiatry and associated healthcare disciplines."],
    sections: [
      { title: "Proposed courses", items: [
        "Advanced local anaesthesia and regional nerve blocks",
        "Skin and minor surgery; advanced nail surgery",
        "Applied foot and ankle anatomy; diagnostic imaging",
        "Suturing, surgical skills and theatre practice",
        "Surgical patient assessment and consent",
        "Surgical wound care and complications",
        "Research methodology, critical appraisal and clinical audit",
      ] },
      { title: "Educational standards", paragraphs: [
        "Each course will have defined entry criteria, learning outcomes, faculty requirements and appropriate assessment. Practical teaching will require suitable supervision and safety arrangements. Course dates, fees and availability will be announced following approval.",
        "Education will be developed with reference to applicable HCPC and other professional standards. Completion does not independently extend clinical scope or confer statutory registration or annotation.",
      ] },
    ],
    cta: { label: "Register course interest", href: "/contact?interest=education#interest" },
  },
  "/research": {
    title: "Research and scholarship", eyebrow: "EVIDENCE. INSIGHT. COLLABORATION.",
    intro: ["The Academy aims to encourage evidence-informed foot and ankle healthcare through research, clinical audit, academic scholarship and professional collaboration."],
    sections: [
      { title: "Proposed opportunities", items: [
        "Research collaboration and clinical audit",
        "Journal discussions and critical appraisal",
        "Scientific meetings and educational presentations",
        "Support for scholarly dissemination and publications",
      ] },
      { title: "Research integrity", paragraphs: ["Projects must meet applicable ethics, consent, confidentiality and data protection requirements. Academy review cannot replace required external approvals."] },
      { title: "Recognition of scholarship", paragraphs: ["Relevant research and teaching may support applications for Membership or Fellowship. Contributions are assessed for quality, relevance and substance rather than publication counts alone."] },
    ],
    cta: { label: "Express interest in research collaboration", href: "/contact?interest=research#interest" },
  },
  "/faculty": {
    title: "Multidisciplinary faculty", eyebrow: "SHARED EXPERTISE. FUTURE OPPORTUNITIES.",
    intro: ["The Academy aims to develop a Multidisciplinary Education and Clinical Faculty, drawing on relevant clinical, surgical, educational and academic expertise."],
    sections: [
      { title: "Areas of contribution", paragraphs: ["Surgical anatomy, theatre practice, asepsis, instrumentation, sterilisation, anaesthesia, diagnostic imaging, rehabilitation, wound care, research and mentorship."] },
      { title: "Future clinical collaboration", paragraphs: [
        "Potential areas include orthopaedics, rheumatology, vascular surgery, radiology, physiotherapy, anaesthetics, pain medicine, diabetes, dermatology, neurology and tissue viability.",
        "Faculty appointments will be based on verified expertise, teaching suitability, professional standing and appropriate credentials, independently of membership grade.",
        "Clinical placements are a future development and require separate agreements, appropriate supervision, indemnity and educational quality assurance. Faculty appointment does not establish approved surgical trainer status.",
      ] },
    ],
    cta: { label: "Express interest in joining the faculty", href: "/contact?interest=faculty#interest" },
  },
  "/governance": {
    title: "Governance and professional standards", eyebrow: "PATIENT SAFETY. INTEGRITY. TRANSPARENCY.",
    intro: ["The Academy is committed to patient safety, professional integrity, transparent membership assessment and responsible education."],
    sections: [
      { title: "Proposed governance structure", items: [
        "Board / Directors - strategy, finance, policy and organisational oversight.",
        "Membership & Credentials Committee - eligibility, assessment and credentialing standards.",
        "Education & Scientific Committee - educational quality, research and scientific activity.",
        "Secretariat - administration, records and correspondence.",
      ] },
      { title: "Professional responsibilities", paragraphs: ["Members must comply with applicable professional standards, including HCPC, GMC and NMC requirements where relevant. Practitioners without statutory registration in their capacity must demonstrate appropriate occupational credentials and comply with applicable law, competence and safety requirements."] },
      { title: "Regulatory independence", paragraphs: [academy.regulatory] },
      { title: "Policies", paragraphs: ["Membership regulations, professional conduct, complaints and appeals, privacy, education governance and relevant policies will be published following formal adoption."] },
    ],
  },
  "/contact": {
    title: "Contact and register your interest", eyebrow: "CONNECT WITH THE ACADEMY",
    intro: ["We welcome enquiries from prospective members, educators, researchers and healthcare professionals interested in contributing to the Academy."],
    sections: [],
  },
  "/privacy": {
    title: "Privacy", eyebrow: "YOUR INFORMATION",
    intro: ["This page explains what happens when you use the Academy's email enquiry form."],
    sections: [
      { title: "Sending your enquiry", paragraphs: ["When you submit the form, your name, email address, profession or role, selected interest, optional message and optional-updates choice are sent to our server and emailed to info@academyofsurgicalpodiatry.co.uk. IONOS provides the Academy's hosting and email services. The form does not save enquiries in a website database; the Academy receives and handles them in its mailbox. Please include only information needed for your enquiry, and do not include patient-identifiable or sensitive clinical information."] },
      { title: "Website operation", paragraphs: ["Temporary rate-limit records use a hashed network identifier and request counts to help prevent misuse of the form. The hosting and email providers may also process technical logs as part of delivering their services. This website does not use advertising cookies or analytics trackers."] },
      { title: "Security verification", paragraphs: ["The enquiry form uses Cloudflare Turnstile to help prevent automated spam. Cloudflare processes technical browser, device and network information to perform this verification. The verification token is checked by our server before an enquiry is emailed. The form's name, profession and message fields are not included in our verification request to Cloudflare. See Cloudflare's privacy policy for details of its processing."] },
      { title: "Optional updates", paragraphs: ["The optional Academy news and programme-updates choice is separate from your enquiry and is not selected by default. If you tick the box, we send your name and email address to Twilio SendGrid for the Academy newsletter list, together with the date, source and wording of your consent. Your enquiry message and profession are not sent to the newsletter service. You can unsubscribe using the link in newsletter emails or by contacting the Academy. Leaving the box unticked does not subscribe you or change an existing subscription.", "Your consent choice is also included in the enquiry email received by the Academy. If automatic newsletter signup is unavailable, the confirmation explains that your request is included in that email for the Academy to follow up."] },
      { title: "Questions about your information", paragraphs: ["For questions about information you have sent to the Academy, or to request that optional email updates stop, contact info@academyofsurgicalpodiatry.co.uk."] },
      { title: "External services", paragraphs: ["Typography is requested from Google Fonts, which receives the network information needed to serve those fonts. Illustrative photography and the Academy logo are served with this website."] },
    ],
  },
  "/terms": {
    title: "Website terms", eyebrow: "WEBSITE INFORMATION",
    intro: ["Website terms and relevant Academy policies will be published following formal adoption."],
    sections: [
      { title: "Developing programmes", paragraphs: ["Membership arrangements, educational programmes and faculty opportunities are in development. Fees, dates and availability will be announced. Registering interest is not a membership application or course booking."] },
      { title: "Professional and regulatory status", paragraphs: [academy.regulatory] },
    ],
  },
  "/accessibility": {
    title: "Accessibility", eyebrow: "ACCESSIBLE INFORMATION",
    intro: ["We aim to make Academy information accessible with a keyboard, screen reader or mobile device."],
    sections: [
      { title: "Using the website", items: ["Navigate links and controls with the keyboard and visible focus indicators.", "View responsive page layouts and descriptive image text.", "Use your browser's text zoom; reduced-motion preferences are respected."] },
    ],
  },
};
export const interestOptions = [
  { value: "membership", label: "Membership" },
  { value: "education", label: "Education" },
  { value: "research", label: "Research" },
  { value: "faculty", label: "Faculty" },
  { value: "general", label: "General enquiry" },
];
