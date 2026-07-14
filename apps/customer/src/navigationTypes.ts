import type { NativeStackScreenProps } from "@react-navigation/native-stack";

export type CustomerStackParamList = {
  Login: undefined;
  Journeys: undefined;
  JourneyDetail: { journeyId: string };
  NewRequest: { journeyId: string; referenceCode: string | null };
  TrackDriver: { legId: string };
};

export type CustomerScreenProps<T extends keyof CustomerStackParamList> =
  NativeStackScreenProps<CustomerStackParamList, T>;
