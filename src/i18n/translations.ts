import type { LanguageCode } from '../types/domain';

export const TRANSLATIONS: Record<
  LanguageCode,
  {
    brand: string;
    navCapabilities: string;
    navPpr: string;
    navPricing: string;
    navValidation: string;
    openWorkspace: string;
    heroHeadline: string;
    heroSubhead: string;
    heroCtaPrimary: string;
    heroCtaSecondary: string;
    dashTitle: string;
    menuDashboard: string;
    menuTenders: string;
    menuTenderDetail: string;
    menuAnalysis: string;
    menuCompliance: string;
    menuCompany: string;
    menuDocuments: string;
    menuBoq: string;
    menuBid: string;
    menuReport: string;
    menuTeam: string;
    menuNotifications: string;
    menuBilling: string;
    menuAdmin: string;
    menuSettings: string;
    signOut: string;
    aiCredits: string;
    langToggle: string;
    disclaimerCompliance: string;
    disclaimerDraft: string;
  }
> = {
  en: {
    brand: 'TenderPilot AI',
    navCapabilities: 'Capabilities',
    navPpr: 'PPR-2025',
    navPricing: 'Pricing',
    navValidation: 'Pilot Program',
    openWorkspace: 'Open Workspace',
    heroHeadline: 'Citation-grounded tender intelligence and deterministic bid preparation for Bangladesh.',
    heroSubhead:
      'Analyze multi-page e-GP tender documents with page-level citations, verify company eligibility under Public Procurement Rules 2025, calculate BOQ margins with exact decimal arithmetic, and assemble human-reviewed bids.',
    heroCtaPrimary: 'Launch Demo Workspace',
    heroCtaSecondary: 'Create Organization Account',
    dashTitle: 'Procurement Command Overview',
    menuDashboard: 'Dashboard',
    menuTenders: 'Tender Discovery',
    menuTenderDetail: 'Tender Workspace',
    menuAnalysis: 'Document Analysis',
    menuCompliance: 'Compliance Matrix',
    menuCompany: 'Company Profiles',
    menuDocuments: 'Document Vault',
    menuBoq: 'BOQ Calculator',
    menuBid: 'Bid Preparation',
    menuReport: 'Analysis Report',
    menuTeam: 'Team & Roles',
    menuNotifications: 'Notifications',
    menuBilling: 'Billing & Plan',
    menuAdmin: 'Admin & Audit',
    menuSettings: 'Settings',
    signOut: 'Sign Out',
    aiCredits: 'AI Credits',
    langToggle: 'বাংলা',
    disclaimerCompliance:
      'Compliance matrix assists bid coordinators and does not constitute a formal legal eligibility declaration. Ambiguous clauses require human legal review.',
    disclaimerDraft:
      'AI-assisted sections are drafts requiring human review and formal sign-off. TenderPilot AI never submits bids automatically to e-GP.',
  },
  bn: {
    brand: 'টেন্ডারপাইলট এআই',
    navCapabilities: 'সক্ষমতা',
    navPpr: 'পিপিআর-২০২৫',
    navPricing: 'প্যাকেজ মূল্য',
    navValidation: 'পাইলট প্রোগ্রাম',
    openWorkspace: 'ওয়ার্কস্পেস খুলুন',
    heroHeadline: 'বাংলাদেশের সরকারি ও কর্পোরেট দরপত্র বিশ্লেষণ এবং নির্ভুল বিড প্রস্তুতি প্ল্যাটফর্ম।',
    heroSubhead:
      'পৃষ্ঠা-ভিত্তিক রেফারেন্সসহ ই-জিপি দরপত্র নথি বিশ্লেষণ করুন, পিপিআর-২০২৫ অনুযায়ী কোম্পানির যোগ্যতা যাচাই করুন, নির্ভুল বিওকিউ (BOQ) খরচ হিসাব করুন এবং মানব-পর্যালোচিত বিড প্রস্তুত করুন।',
    heroCtaPrimary: 'ডেমো ওয়ার্কস্পেস চালু করুন',
    heroCtaSecondary: 'প্রতিষ্ঠানের অ্যাকাউন্ট খুলুন',
    dashTitle: 'দরপত্র ও প্রকিউরমেন্ট ড্যাশবোর্ড',
    menuDashboard: 'ড্যাশবোর্ড',
    menuTenders: 'দরপত্র অনুসন্ধান',
    menuTenderDetail: 'দরপত্র ওয়ার্কস্পেস',
    menuAnalysis: 'নথি বিশ্লেষণ',
    menuCompliance: 'কমপ্লায়েন্স ম্যাট্রিক্স',
    menuCompany: 'কোম্পানি প্রোফাইল',
    menuDocuments: 'নথিপত্র ভল্ট',
    menuBoq: 'বিওকিউ ক্যালকুলেটর',
    menuBid: 'বিড প্রস্তুতি',
    menuReport: 'বিশ্লেষণ রিপোর্ট',
    menuTeam: 'টিম ও ভূমিকা',
    menuNotifications: 'বিজ্ঞপ্তি',
    menuBilling: 'বিলিং ও প্ল্যান',
    menuAdmin: 'অ্যাডমিন ও অডিট',
    menuSettings: 'সেটিংস',
    signOut: 'সাইন আউট',
    aiCredits: 'এআই ক্রেডিট',
    langToggle: 'English',
    disclaimerCompliance:
      'কমপ্লায়েন্স ম্যাট্রিক্স শুধুমাত্র সহায়ক বিশ্লেষণ দেয় এবং এটি চূড়ান্ত আইনি যোগ্যতার ঘোষণা নয়। অস্পষ্ট শর্তাবলী মানব পর্যালোচনার জন্য চিহ্নিত করা হয়।',
    disclaimerDraft:
      'এআই দ্বারা প্রস্তুতকৃত খসড়া অবশ্যই মানব পর্যালোচনা ও অনুমোদন সাপেক্ষ। টেন্ডারপাইলট স্বয়ংক্রিয়ভাবে ই-জিপিতে দরপত্র দাখিল করে না।',
  },
};
