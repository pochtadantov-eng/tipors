import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

/** Soft iridescent silk — gentle drifting blobs (Pamper-style). */
export function SilkBackground() {
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  const c = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = (v: Animated.Value, duration: number, delay = 0) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(v, {
            toValue: 0,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ).start();

    loop(a, 14000);
    loop(b, 18000, 900);
    loop(c, 22000, 1600);
  }, [a, b, c]);

  const drift = (v: Animated.Value, x: number, y: number) => ({
    transform: [
      {
        translateX: v.interpolate({
          inputRange: [0, 1],
          outputRange: [-x, x],
        }),
      },
      {
        translateY: v.interpolate({
          inputRange: [0, 1],
          outputRange: [-y, y],
        }),
      },
      {
        scale: v.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [1, 1.12, 1],
        }),
      },
    ],
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={["#f7f4ff", "#ebe4ff", "#dff5ef", "#f3eefc"]}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[styles.blob, styles.blobA, drift(a, 36, 48)]}>
        <LinearGradient
          colors={["rgba(186,160,255,0.55)", "rgba(186,160,255,0.05)"]}
          style={styles.fill}
        />
      </Animated.View>
      <Animated.View style={[styles.blob, styles.blobB, drift(b, 42, 28)]}>
        <LinearGradient
          colors={["rgba(140,230,200,0.5)", "rgba(140,230,200,0.04)"]}
          style={styles.fill}
        />
      </Animated.View>
      <Animated.View style={[styles.blob, styles.blobC, drift(c, 28, 40)]}>
        <LinearGradient
          colors={["rgba(210,190,255,0.45)", "rgba(255,255,255,0.05)"]}
          style={styles.fill}
        />
      </Animated.View>
      <LinearGradient
        colors={["rgba(255,255,255,0.35)", "transparent", "rgba(230,245,240,0.4)"]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  blob: {
    position: "absolute",
    width: 320,
    height: 320,
    borderRadius: 999,
    overflow: "hidden",
    opacity: 0.9,
  },
  blobA: { top: -40, left: -60 },
  blobB: { top: 180, right: -80 },
  blobC: { bottom: 40, left: 20 },
  fill: { flex: 1 },
});
