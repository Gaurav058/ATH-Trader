import { View, Text } from "react-native";

export default function RootLayout() {
  return (
    <View style={{ flex: 1, backgroundColor: "red", justifyContent: "center", alignItems: "center" }}>
      <Text style={{ color: "white", fontSize: 28, fontWeight: "bold", textAlign: "center" }}>
        HELLO FROM{"\n"}AERONEX
      </Text>
    </View>
  );
}
