import localFont from "next/font/local";

export const nunito = localFont({
  src: "../fonts/Nunito-Variable.woff2",
  variable: "--font-heading",
  weight: "200 900",
  style: "normal",
  display: "swap",
});

export const nunitoSans = localFont({
  src: "../fonts/NunitoSans-Variable.woff2",
  variable: "--font-body",
  weight: "200 900",
  style: "normal",
  display: "swap",
});
