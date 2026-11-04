import {
  loadPublicFinalistShowcaseCards,
  type PublicFinalistProfileCard,
} from "@/server/services/finalist-public-profile-service";

export type PublicFinalistShowcaseItem = PublicFinalistProfileCard;

export async function loadPublicFinalistShowcaseItems(params: {
  competitionId: string;
  finalistPublicationEnabled: boolean;
}): Promise<PublicFinalistShowcaseItem[]> {
  return loadPublicFinalistShowcaseCards(params);
}
