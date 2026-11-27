import { useColorScheme } from 'react-native';

const light = {
  bg: '#F3F7FB',
  card: '#FFFFFF',
  text: '#0B2545',
  muted: '#5B6B82',
  border: '#DCE5EF',
  primary: '#13315C',
  accent: '#2EC4FF',
  accentText: '#FFFFFF',
  hot: '#FF6A3D',
  cool: '#2EC4FF',
  danger: '#D64545',
  chip: '#E8EEF6',
};

const dark: typeof light = {
  bg: '#0A1424',
  card: '#13223A',
  text: '#EAF2FB',
  muted: '#93A4BC',
  border: '#22344F',
  primary: '#8FD8FF',
  accent: '#2EC4FF',
  accentText: '#04121F',
  hot: '#FF8A5C',
  cool: '#5BD3FF',
  danger: '#FF6B6B',
  chip: '#1B2D4A',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const LED_PRESETS = ['#2EC4FF', '#FFFFFF', '#FFB347', '#FF4D6D', '#7CFF6B', '#A06BFF', '#FFE14D', '#00E5C3'];
