import type { NativeStackScreenProps } from "@react-navigation/native-stack";

export type DriverStackParamList = {
  Login: undefined;
  Legs: undefined;
  LegDetail: { legId: string };
};

export type DriverScreenProps<T extends keyof DriverStackParamList> =
  NativeStackScreenProps<DriverStackParamList, T>;
