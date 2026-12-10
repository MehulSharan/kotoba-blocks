// src/components/TofuMascot.tsx — Tofu-kun, our mascot.
// Pure SVG (no image assets). Idle life is three cheap layers:
//   1. the slow bob (translateY loop, as before),
//   2. a sway — a gentle rotate INTERPOLATED off the same bob driver, so
//      one animation loop yields two transforms (float + tilt together),
//   3. a blink — every 2.6–5.2s the eyes snap shut for 140ms. The blink
//      is a state re-render, not an animation: react-native-svg transforms
//      can't ride the native driver, and this SVG is small enough that a
//      140ms re-render twice a minute is the cheapest reliable way to make
//      the mascot feel alive on every platform. The wait is randomized
//      (recursive timeout, never setInterval) — a metronomic blink reads
//      as a bug; a random one reads as a creature.
// blink={false} freezes the eyes open for surfaces where a mid-blink
// capture would be wrong (the results hero card / future share PNG).

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';

export type Mood = 'happy' | 'idle' | 'sad';

interface Props {
  size?: number;
  mood?: Mood;
  bob?: boolean;
  blink?: boolean;
}

export function TofuMascot({ size = 140, mood = 'happy', bob = true, blink = true }: Props) {
  const y = useRef(new Animated.Value(0)).current;
  const [eyesClosed, setEyesClosed] = useState(false);

  useEffect(() => {
    if (!bob) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(y, {
          toValue: -7,
          duration: 1300,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(y, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [bob, y]);

  useEffect(() => {
    if (!blink) return;
    let alive = true;
    // One handle, always pointing at whichever timer is pending (the open
    // wait or the 140ms shut) — cleanup cancels exactly what's in flight.
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (wait: number) => {
      timer = setTimeout(() => {
        if (!alive) return;
        setEyesClosed(true);
        timer = setTimeout(() => {
          if (!alive) return;
          setEyesClosed(false);
          schedule(2600 + Math.random() * 2600);
        }, 140);
      }, wait);
    };
    schedule(2600 + Math.random() * 2600);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [blink]);

  const ink = colors.ink;
  // Sway rides the bob: highest point tilts one way, rest the other.
  const sway = y.interpolate({
    inputRange: [-7, 0],
    outputRange: ['1.6deg', '-1.2deg'],
  });

  return (
    <Animated.View style={{ transform: [{ translateY: y }, { rotate: sway }] }}>
      <Svg width={size} height={size} viewBox="0 0 128 128">
        {/* arms */}
        <Rect x={2} y={62} width={16} height={12} rx={6} fill="#FFFFFF" stroke={ink} strokeWidth={4} />
        <Rect x={110} y={62} width={16} height={12} rx={6} fill="#FFFFFF" stroke={ink} strokeWidth={4} />
        {/* body */}
        <Rect x={16} y={18} width={96} height={94} rx={20} fill="#FFFFFF" stroke={ink} strokeWidth={5} />
        {/* eyes + highlights — the blink swaps circles for shut lines and
            hides the (eyeball-attached) highlights */}
        {eyesClosed ? (
          <>
            <Path d="M42 62 L54 62" stroke={ink} strokeWidth={4.5} strokeLinecap="round" />
            <Path d="M74 62 L86 62" stroke={ink} strokeWidth={4.5} strokeLinecap="round" />
          </>
        ) : (
          <>
            <Circle cx={48} cy={62} r={6} fill={ink} />
            <Circle cx={80} cy={62} r={6} fill={ink} />
            <Circle cx={50} cy={60} r={2} fill="#FFFFFF" />
            <Circle cx={82} cy={60} r={2} fill="#FFFFFF" />
          </>
        )}
        {/* blush */}
        <Ellipse cx={34} cy={80} rx={7} ry={4.5} fill="#FFB5B5" />
        <Ellipse cx={94} cy={80} rx={7} ry={4.5} fill="#FFB5B5" />
        {/* mouth by mood */}
        {mood === 'happy' && (
          <Path d="M50 80 Q64 94 78 80" stroke={ink} strokeWidth={4.5} fill="none" strokeLinecap="round" />
        )}
        {mood === 'idle' && (
          <Path d="M56 86 Q64 91 72 86" stroke={ink} strokeWidth={4.5} fill="none" strokeLinecap="round" />
        )}
        {mood === 'sad' && (
          <Path d="M50 92 Q64 78 78 92" stroke={ink} strokeWidth={4.5} fill="none" strokeLinecap="round" />
        )}
        {mood === 'sad' && (
          <>
            <Path d="M40 50 L54 56" stroke={ink} strokeWidth={4} strokeLinecap="round" />
            <Path d="M88 50 L74 56" stroke={ink} strokeWidth={4} strokeLinecap="round" />
          </>
        )}
      </Svg>
    </Animated.View>
  );
}
