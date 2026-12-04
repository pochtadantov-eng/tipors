export type Country = {
  code: string;
  name: string;
  dial: string;
  flag: string;
};

export const COUNTRIES: Country[] = [
  { code: "KZ", name: "Kazakhstan", dial: "7", flag: "🇰🇿" },
  { code: "RU", name: "Russia", dial: "7", flag: "🇷🇺" },
  { code: "UZ", name: "Uzbekistan", dial: "998", flag: "🇺🇿" },
  { code: "KG", name: "Kyrgyzstan", dial: "996", flag: "🇰🇬" },
  { code: "BY", name: "Belarus", dial: "375", flag: "🇧🇾" },
  { code: "UA", name: "Ukraine", dial: "380", flag: "🇺🇦" },
  { code: "TR", name: "Turkey", dial: "90", flag: "🇹🇷" },
  { code: "AE", name: "United Arab Emirates", dial: "971", flag: "🇦🇪" },
  { code: "DE", name: "Germany", dial: "49", flag: "🇩🇪" },
  { code: "US", name: "United States", dial: "1", flag: "🇺🇸" },
  { code: "GB", name: "United Kingdom", dial: "44", flag: "🇬🇧" },
  { code: "PL", name: "Poland", dial: "48", flag: "🇵🇱" },
];

export const DEFAULT_COUNTRY = COUNTRIES[0];
