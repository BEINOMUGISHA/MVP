import { convexQuery } from './session';

export interface MobileLandlordPortfolio {
  landlord: { _id: string; fullName: string; companyName?: string; isVerified: boolean };
  properties: Array<{
    propertyId: string;
    title: string;
    imageUrl?: string | null;
    district?: string | null;
    isOccupied: boolean;
    rentAmount: number;
    income: number;
  }>;
  totalProperties: number;
  occupiedProperties: number;
  occupancyRate: number;
  totalIncome: number;
}

/** The signed-in landlord's own portfolio; authorization is enforced by Convex. */
export function getMyLandlordPortfolio() {
  return convexQuery<MobileLandlordPortfolio[]>('portfolio:myPortfolio');
}
