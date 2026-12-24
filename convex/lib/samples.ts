import type { LocationInput } from "./types";

export interface SampleBill {
  id: string;
  shortLabel: string;
  priceTag: string;
  rawInput: string;
  location: LocationInput;
}

export const SAMPLE_BILLS: SampleBill[] = [
  {
    id: "austin-brakes",
    shortLabel: "Austin brake quote",
    priceTag: "$680",
    rawInput:
      "QuickFix Auto quoted me $680.00 total: Front brake pads $210.00, Front rotors pair $290.00, Labor 1.5 hrs $145.00, Shop supplies fee $35.00.",
    location: {
      label: "Austin, TX",
      lat: 30.2672,
      lng: -97.7431,
      source: "sample",
    },
  },
  {
    id: "sf-wireless",
    shortLabel: "SF wireless bill",
    priceTag: "$92/mo",
    rawInput:
      "Monthly AT&T Unlimited Extra bill: Base plan $75.99/mo, Admin & Telco Recovery Charge $3.99/mo, Regulatory Cost Recovery $2.52/mo, Taxes & Surcharges $9.50/mo. Total due $92.00/mo.",
    location: {
      label: "San Francisco, CA",
      lat: 37.7749,
      lng: -122.4194,
      source: "sample",
    },
  },
  {
    id: "seattle-dental",
    shortLabel: "Seattle dental visit",
    priceTag: "$340",
    rawInput:
      "Downtown Dental estimate: Adult prophylaxis cleaning $155.00, Bitewing X-rays $95.00, Periodic oral exam $90.00. Total $340.00.",
    location: {
      label: "Seattle, WA",
      lat: 47.6062,
      lng: -122.3321,
      source: "sample",
    },
  },
];
