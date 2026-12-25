export interface SupportedLanguage {
  code: string;
  label: string;
  nativeLabel: string;
  isIndianLanguage: boolean;
  ttsSpeakerV4: string;
  supportsTranslate: boolean;
  supportsStt: boolean;
  supportsTts: boolean;
  supportsDocAi: boolean;
}

/**
 * Shared language registry verified against Sarvam AI docs (10 Indian languages + en-IN).
 * Every language listed here works across Document AI, Translate, Saaras v4 STT, and Bulbul v4 Flash TTS.
 */
export const SUPPORTED_LANGUAGES: readonly SupportedLanguage[] = [
  {
    code: "en-IN",
    label: "English (India)",
    nativeLabel: "English",
    isIndianLanguage: false,
    ttsSpeakerV4: "simran_en_customer",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "hi-IN",
    label: "Hindi",
    nativeLabel: "हिन्दी",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "mr-IN",
    label: "Marathi",
    nativeLabel: "मराठी",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "bn-IN",
    label: "Bengali",
    nativeLabel: "বাংলা",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "ta-IN",
    label: "Tamil",
    nativeLabel: "தமிழ்",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "te-IN",
    label: "Telugu",
    nativeLabel: "తెలుగు",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "gu-IN",
    label: "Gujarati",
    nativeLabel: "ગુજરાતી",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "kn-IN",
    label: "Kannada",
    nativeLabel: "ಕನ್ನಡ",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "ml-IN",
    label: "Malayalam",
    nativeLabel: "മലയാളം",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "pa-IN",
    label: "Punjabi",
    nativeLabel: "ਪੰਜਾਬੀ",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
  {
    code: "od-IN",
    label: "Odia",
    nativeLabel: "ଓଡ଼ିଆ",
    isIndianLanguage: true,
    ttsSpeakerV4: "shubh_enhi_ads",
    supportsTranslate: true,
    supportsStt: true,
    supportsTts: true,
    supportsDocAi: true,
  },
] as const;

export const LANGUAGE_BY_CODE = new Map<string, SupportedLanguage>(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l])
);

export function getLanguageOrDefault(code?: string): SupportedLanguage {
  if (code && LANGUAGE_BY_CODE.has(code)) {
    return LANGUAGE_BY_CODE.get(code)!;
  }
  return SUPPORTED_LANGUAGES[0];
}
