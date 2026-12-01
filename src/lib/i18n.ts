"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import React from "react";

export type Language = "en" | "ur" | "ar" | "es" | "fr" | "it";

export const LANGUAGE_OPTIONS: Array<{ value: Language; label: string }> = [
  { value: "en", label: "English" },
  { value: "ur", label: "Urdu" },
  { value: "ar", label: "Arabic" },
  { value: "es", label: "Español" },
  { value: "fr", label: "Français" },
  { value: "it", label: "Italiano" },
];

const translations = {
  en: {
    explore: "Explore", seaGate: "Sea Gate", aiAgents: "AI Agents", trips: "My Trips",
    operators: "Rental Partners", admin: "Admin", signIn: "Sign in", getStarted: "Get started",
    roleTitle: "How will you use TideBook?", roleSubtitle: "Choose your role to personalize sign-in.",
    customer: "Customer / Explorer", customerDescription: "Discover and book beach huts, boats, jet skis, and coastal gear.",
    partner: "Rental Partner / Host", partnerDescription: "List boats, huts, jet skis, and marine or water-sports equipment.",
    continue: "Continue", email: "Email address", password: "Password", google: "Sign in with Google",
    booking: "Booking", contact: "Contact host", emailHost: "Email", callHost: "Call", whatsapp: "WhatsApp",
    pickup: "Pickup location", liveSea: "Live Sea Gate", unavailable: "Unavailable",
  },
  ur: {
    explore: "دریافت کریں", seaGate: "سی گیٹ", aiAgents: "AI ایجنٹس", trips: "میرے سفر",
    operators: "کرایہ دار شراکت دار", admin: "منتظم", signIn: "سائن ان", getStarted: "شروع کریں",
    roleTitle: "آپ TideBook کیسے استعمال کریں گے؟", roleSubtitle: "سائن ان کو ذاتی بنانے کے لیے کردار منتخب کریں۔",
    customer: "گاہک / مسافر", customerDescription: "بیچ ہٹ، کشتی، جیٹ اسکائی اور ساحلی سامان دریافت اور بک کریں۔",
    partner: "کرایہ دار / میزبان", partnerDescription: "کشتی، ہٹ، جیٹ اسکائی اور ساحلی کھیل کا سامان فہرست کریں۔",
    continue: "جاری رکھیں", email: "ای میل", password: "پاس ورڈ", google: "Google سے سائن ان",
    booking: "بکنگ", contact: "میزبان سے رابطہ", emailHost: "ای میل", callHost: "کال", whatsapp: "WhatsApp",
    pickup: "پک اپ مقام", liveSea: "لائیو سی گیٹ", unavailable: "دستیاب نہیں",
  },
  ar: {
    explore: "استكشف", seaGate: "بوابة البحر", aiAgents: "وكلاء الذكاء", trips: "رحلاتي",
    operators: "شركاء التأجير", admin: "الإدارة", signIn: "تسجيل الدخول", getStarted: "ابدأ",
    roleTitle: "كيف ستستخدم TideBook؟", roleSubtitle: "اختر دورك لتخصيص تسجيل الدخول.",
    customer: "عميل / مستكشف", customerDescription: "اكتشف واحجز الأكواخ والقوارب والدراجات المائية والمعدات الساحلية.",
    partner: "شريك تأجير / مضيف", partnerDescription: "اعرض القوارب والأكواخ والدراجات المائية ومعدات الرياضات المائية.",
    continue: "متابعة", email: "البريد الإلكتروني", password: "كلمة المرور", google: "تسجيل الدخول عبر Google",
    booking: "حجز", contact: "تواصل مع المضيف", emailHost: "البريد", callHost: "اتصال", whatsapp: "واتساب",
    pickup: "موقع الاستلام", liveSea: "بوابة بحرية مباشرة", unavailable: "غير متاح",
  },
  es: {
    explore: "Explorar", seaGate: "Sea Gate", aiAgents: "Agentes IA", trips: "Mis viajes",
    operators: "Socios", admin: "Administrador", signIn: "Iniciar sesión", getStarted: "Empezar",
    roleTitle: "¿Cómo usarás TideBook?", roleSubtitle: "Elige tu rol para personalizar el inicio.",
    customer: "Cliente / Explorador", customerDescription: "Descubre y reserva cabañas, barcos, motos acuáticas y equipo costero.",
    partner: "Socio de alquiler / Anfitrión", partnerDescription: "Publica barcos, cabañas, motos acuáticas y equipo deportivo acuático.",
    continue: "Continuar", email: "Correo electrónico", password: "Contraseña", google: "Iniciar con Google",
    booking: "Reserva", contact: "Contactar anfitrión", emailHost: "Correo", callHost: "Llamar", whatsapp: "WhatsApp",
    pickup: "Lugar de recogida", liveSea: "Sea Gate en vivo", unavailable: "No disponible",
  },
  fr: {
    explore: "Explorer", seaGate: "Sea Gate", aiAgents: "Agents IA", trips: "Mes voyages",
    operators: "Partenaires", admin: "Administration", signIn: "Se connecter", getStarted: "Commencer",
    roleTitle: "Comment utiliserez-vous TideBook ?", roleSubtitle: "Choisissez votre rôle pour personnaliser la connexion.",
    customer: "Client / Explorateur", customerDescription: "Découvrez et réservez cabanes, bateaux, jet-skis et matériel côtier.",
    partner: "Partenaire de location / Hôte", partnerDescription: "Publiez bateaux, cabanes, jet-skis et équipements nautiques.",
    continue: "Continuer", email: "Adresse e-mail", password: "Mot de passe", google: "Se connecter avec Google",
    booking: "Réservation", contact: "Contacter l’hôte", emailHost: "E-mail", callHost: "Appeler", whatsapp: "WhatsApp",
    pickup: "Lieu de collecte", liveSea: "Sea Gate en direct", unavailable: "Indisponible",
  },
  it: {
    explore: "Esplora", seaGate: "Sea Gate", aiAgents: "Agenti IA", trips: "I miei viaggi",
    operators: "Partner", admin: "Amministrazione", signIn: "Accedi", getStarted: "Inizia",
    roleTitle: "Come userai TideBook?", roleSubtitle: "Scegli il tuo ruolo per personalizzare l'accesso.",
    customer: "Cliente / Esploratore", customerDescription: "Scopri e prenota capanne, barche, jet ski e attrezzatura costiera.",
    partner: "Partner di noleggio / Host", partnerDescription: "Inserisci barche, capanne, jet ski e attrezzature acquatiche.",
    continue: "Continua", email: "Indirizzo e-mail", password: "Password", google: "Accedi con Google",
    booking: "Prenotazione", contact: "Contatta l'host", emailHost: "Email", callHost: "Chiama", whatsapp: "WhatsApp",
    pickup: "Luogo di ritiro", liveSea: "Sea Gate live", unavailable: "Non disponibile",
  },
} as const;

type TranslationKey = keyof (typeof translations)["en"];
interface I18nContextValue { language: Language; setLanguage: (language: Language) => void; t: (key: TranslationKey) => string }
const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");

  useEffect(() => {
    const stored = localStorage.getItem("tidebook_language") as Language | null;
    if (stored && LANGUAGE_OPTIONS.some((option) => option.value === stored)) setLanguageState(stored);
  }, []);

  const setLanguage = (next: Language) => {
    setLanguageState(next);
    localStorage.setItem("tidebook_language", next);
    document.cookie = `tidebook_language=${next};path=/;max-age=31536000;SameSite=Lax`;
  };

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" || language === "ur" ? "rtl" : "ltr";
  }, [language]);

  const t = (key: TranslationKey) => String(translations[language][key] ?? translations.en[key]);
  return React.createElement(I18nContext.Provider, { value: { language, setLanguage, t } }, children);
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside LanguageProvider");
  return context;
}
