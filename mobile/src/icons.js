import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Те же линейные иконки, что на сайте (web/shell.js)
const ICONS = {
  dash: <><Rect x={3} y={3} width={7} height={7} rx={1.5}/><Rect x={14} y={3} width={7} height={7} rx={1.5}/><Rect x={3} y={14} width={7} height={7} rx={1.5}/><Rect x={14} y={14} width={7} height={7} rx={1.5}/></>,
  plus: <><Circle cx={12} cy={12} r={8.5}/><Path d="M12 8.500v7M8.500 12h7"/></>,
  orders: <><Path d="M5 8h14l1 12.500H4zM8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500"/></>,
  chat: <><Path d="M4 5h16v11.500H11L6.500 20v-3.500H4zM8.500 11h.01M12 11h.01M15.500 11h.01"/></>,
  user: <><Circle cx={12} cy={8} r={3.8}/><Path d="M4.500 20.500c0-4 3.300-6.500 7.500-6.500s7.500 2.500 7.500 6.500"/></>,
  box: <><Path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/></>,
  couriers: <><Circle cx={6} cy={17.5} r={2.5}/><Circle cx={18} cy={17.5} r={2.5}/><Path d="M8.500 17.500h7l-2-9H10M15 5h2.500l1.500 9.500M3 11h5.500"/></>,
  clock: <><Circle cx={12} cy={12} r={8.5}/><Path d="M12 7v5l3.500 2"/></>,
  users: <><Circle cx={9} cy={8} r={3.5}/><Path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.500 2.400 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.900 3.500 5.500"/></>,
  search: <><Circle cx={11} cy={11} r={6.5}/><Path d="M16 16l4.500 4.500"/></>,
  store: <><Path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9.500 20v-5.500h5V20"/></>,
  pin: <><Path d="M12 21c4.500-4.500 7-8 7-11a7 7 0 0 0-14 0c0 3 2.500 6.500 7 11z"/><Circle cx={12} cy={10} r={2.5}/></>,
  more: <><Circle cx={5} cy={12} r={1.3}/><Circle cx={12} cy={12} r={1.3}/><Circle cx={19} cy={12} r={1.3}/></>,
  crm: <><Path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/></>,

  home: <Path d="M4 11.5L12 4.5l8 7M6 10v9.5h12V10"/>,
  back: <Path d="M14.5 5.5L8 12l6.5 6.5"/>,
};
export function Icon({ name, size = 20, color }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</Svg>;
}
