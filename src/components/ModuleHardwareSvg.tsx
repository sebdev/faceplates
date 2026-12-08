import React from 'react';
import { getModuleDef } from '../data/modules';
import { PlacedModule } from '../types/project';

/**
 * Définitions SVG partagées (métal chromé, plastique anodisé noir mat, capot aviation translucide,
 * touches blanches translucides à rétroéclairage LED vert Switchology, ombres réalistes).
 */
export const ModuleHardwareDefs: React.FC<{ idPrefix?: string }> = ({ idPrefix = 'hw' }) => (
  <defs>
    <linearGradient id={`${idPrefix}-chrome`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#ffffff" />
      <stop offset="25%" stopColor="#d4dce6" />
      <stop offset="50%" stopColor="#6b7a8f" />
      <stop offset="75%" stopColor="#e2e8f0" />
      <stop offset="100%" stopColor="#3f4c5e" />
    </linearGradient>

    <linearGradient id={`${idPrefix}-bat`} x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stopColor="#4b5563" />
      <stop offset="24%" stopColor="#f8fafc" />
      <stop offset="48%" stopColor="#cbd5e1" />
      <stop offset="78%" stopColor="#374151" />
      <stop offset="100%" stopColor="#9ca3af" />
    </linearGradient>

    <radialGradient id={`${idPrefix}-bat-tip`} cx="34%" cy="28%" r="68%">
      <stop offset="0%" stopColor="#ffffff" />
      <stop offset="42%" stopColor="#d1d5db" />
      <stop offset="100%" stopColor="#4b5563" />
    </radialGradient>

    <radialGradient id={`${idPrefix}-dark-metal`} cx="35%" cy="28%" r="72%">
      <stop offset="0%" stopColor="#434d5e" />
      <stop offset="55%" stopColor="#1f2530" />
      <stop offset="100%" stopColor="#0d1016" />
    </radialGradient>

    <radialGradient id={`${idPrefix}-knob-top`} cx="32%" cy="26%" r="74%">
      <stop offset="0%" stopColor="#3b4455" />
      <stop offset="58%" stopColor="#1b2029" />
      <stop offset="100%" stopColor="#0d1016" />
    </radialGradient>

    <linearGradient id={`${idPrefix}-guard-red`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#f87171" />
      <stop offset="28%" stopColor="#dc2626" />
      <stop offset="72%" stopColor="#991b1b" />
      <stop offset="100%" stopColor="#651212" />
    </linearGradient>

    <radialGradient id={`${idPrefix}-push-red`} cx="34%" cy="28%" r="70%">
      <stop offset="0%" stopColor="#fecaca" />
      <stop offset="32%" stopColor="#ef4444" />
      <stop offset="78%" stopColor="#b91c1c" />
      <stop offset="100%" stopColor="#7f1d1d" />
    </radialGradient>

    {/* Touche blanche translucide rétroéclairée vert (signature Switchology) */}
    <radialGradient id={`${idPrefix}-sw-key-lit`} cx="50%" cy="46%" r="65%">
      <stop offset="0%" stopColor="#f4fff7" />
      <stop offset="48%" stopColor="#d8f8e1" />
      <stop offset="85%" stopColor="#86efac" />
      <stop offset="100%" stopColor="#4ade80" />
    </radialGradient>

    {/* Touche blanche translucide éteinte */}
    <linearGradient id={`${idPrefix}-sw-key-off`} x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stopColor="#f1f5f9" />
      <stop offset="55%" stopColor="#dbe2ea" />
      <stop offset="100%" stopColor="#b6c2d0" />
    </linearGradient>

    <linearGradient id={`${idPrefix}-fader-cap`} x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stopColor="#374151" />
      <stop offset="45%" stopColor="#1f2530" />
      <stop offset="100%" stopColor="#11151d" />
    </linearGradient>

    <radialGradient id={`${idPrefix}-led-green`} cx="35%" cy="30%" r="68%">
      <stop offset="0%" stopColor="#ecfdf5" />
      <stop offset="32%" stopColor="#4ade80" />
      <stop offset="76%" stopColor="#16a34a" />
      <stop offset="100%" stopColor="#14532d" />
    </radialGradient>

    <linearGradient id={`${idPrefix}-tile-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stopColor="#262c37" />
      <stop offset="55%" stopColor="#1c212b" />
      <stop offset="100%" stopColor="#151921" />
    </linearGradient>

    <filter id={`${idPrefix}-shadow`} x="-35%" y="-35%" width="170%" height="170%">
      <feDropShadow dx="0.4" dy="1.1" stdDeviation="0.95" floodColor="#000000" floodOpacity="0.62" />
    </filter>

    <filter id={`${idPrefix}-green-glow`} x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="0" dy="0" stdDeviation="1.15" floodColor="#22c55e" floodOpacity="0.65" />
    </filter>
  </defs>
);

function hexPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    pts.push(`${(cx + Math.cos(a) * radius).toFixed(2)},${(cy + Math.sin(a) * radius).toFixed(2)}`);
  }
  return pts.join(' ');
}

function knurledKnobPath(rOuter: number, rInner: number, teeth: number): string {
  const pts: string[] = [];
  const total = teeth * 2;
  for (let i = 0; i < total; i++) {
    const a = (i / total) * Math.PI * 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push(`${i === 0 ? 'M' : 'L'} ${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`);
  }
  return `${pts.join(' ')} Z`;
}

/**
 * Touche Switchology caractéristique : puits noir + capuchon blanc translucide rétroéclairé vert + encadrement étiquette
 */
const SwitchologyKeycap: React.FC<{
  cx: number;
  cy: number;
  w: number;
  h: number;
  r?: number;
  backlit: boolean;
  idPrefix: string;
}> = ({ cx, cy, w, h, r = 1.2, backlit, idPrefix }) => {
  const pad = Math.min(w, h) * 0.11;
  const innerW = Math.max(2, w - pad * 2);
  const innerH = Math.max(2, h - pad * 2);
  return (
    <g transform={`translate(${cx} ${cy})`}>
      {/* Puits encastré */}
      <rect
        x={-w / 2 - 0.65}
        y={-h / 2 - 0.65}
        width={w + 1.3}
        height={h + 1.3}
        rx={r + 0.45}
        fill="#090c11"
        stroke="#2c3545"
        strokeWidth={0.35}
      />
      {/* Halo LED vert sous le capuchon */}
      {backlit && (
        <rect
          x={-w / 2 - 0.2}
          y={-h / 2 - 0.2}
          width={w + 0.4}
          height={h + 0.4}
          rx={r + 0.15}
          fill="#22c55e"
          opacity={0.45}
          filter={`url(#${idPrefix}-green-glow)`}
        />
      )}
      {/* Corps translucide du capuchon */}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={r}
        fill={backlit ? `url(#${idPrefix}-sw-key-lit)` : `url(#${idPrefix}-sw-key-off)`}
        stroke={backlit ? '#4ade80' : '#94a3b8'}
        strokeWidth={0.4}
        filter={`url(#${idPrefix}-shadow)`}
      />
      {/* Fenêtre transparente porte-étiquette */}
      <rect
        x={-innerW / 2}
        y={-innerH / 2}
        width={innerW}
        height={innerH}
        rx={Math.max(0.4, r * 0.65)}
        fill={backlit ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.3)'}
        stroke={backlit ? 'rgba(22, 163, 74, 0.32)' : 'rgba(100, 116, 139, 0.35)'}
        strokeWidth={0.3}
      />
      {/* Reflet supérieur de la lentille */}
      <rect
        x={-innerW / 2 + 0.5}
        y={-innerH / 2 + 0.4}
        width={Math.max(1, innerW - 1)}
        height={Math.max(0.7, innerH * 0.22)}
        rx={0.4}
        fill="rgba(255,255,255,0.55)"
      />
    </g>
  );
};

const ToggleNutAndBat: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  idPrefix: string;
}> = ({ cx, cy, scale = 1, idPrefix }) => (
  <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
    {/* Rondelle crantée */}
    <circle cx={0} cy={0} r={8.8} fill="#2d3748" stroke="#11161f" strokeWidth={0.45} />
    {/* Écrou hexagonal chromé */}
    <polygon
      points={hexPoints(0, 0, 7.6)}
      fill={`url(#${idPrefix}-chrome)`}
      stroke="#334155"
      strokeWidth={0.4}
      filter={`url(#${idPrefix}-shadow)`}
    />
    {/* Filetage cylindrique */}
    <circle cx={0} cy={0} r={5.4} fill="#475569" stroke="#e2e8f0" strokeWidth={0.45} />
    <circle cx={0} cy={0} r={4.2} fill="#0b0f16" />
    {/* Ombre portée du levier */}
    <ellipse cx={1.3} cy={-3.8} rx={2.5} ry={4.8} fill="rgba(0,0,0,0.48)" />
    {/* Tige du levier métallique */}
    <path
      d="M -1.6 0.4 L -2.35 -7.2 A 2.35 2.35 0 1 1 2.35 -7.2 L 1.6 0.4 Z"
      fill={`url(#${idPrefix}-bat)`}
      stroke="#475569"
      strokeWidth={0.3}
    />
    {/* Extrémité sphérique polie */}
    <circle
      cx={0}
      cy={-7.3}
      r={2.55}
      fill={`url(#${idPrefix}-bat-tip)`}
      stroke="#64748b"
      strokeWidth={0.25}
    />
  </g>
);

const RedPushButton: React.FC<{ cx: number; cy: number; idPrefix: string }> = ({
  cx,
  cy,
  idPrefix,
}) => (
  <g transform={`translate(${cx} ${cy})`} filter={`url(#${idPrefix}-shadow)`}>
    <circle cx={0} cy={0} r={5.0} fill={`url(#${idPrefix}-chrome)`} stroke="#334155" strokeWidth={0.35} />
    <circle cx={0} cy={0} r={4.3} fill="#0b0f16" />
    <circle cx={0} cy={0} r={3.9} fill={`url(#${idPrefix}-push-red)`} stroke="#fca5a5" strokeWidth={0.28} />
    <circle cx={0} cy={0} r={2.9} fill="none" stroke="rgba(255,255,255,0.26)" strokeWidth={0.3} />
  </g>
);

interface ModuleHardwareBodyProps {
  moduleId: string;
  idPrefix?: string;
  showTileBacking?: boolean;
  backlit?: boolean;
  tileWidth?: number;
  tileHeight?: number;
  customShape?: PlacedModule['customShape'];
  customWidth?: number;
  customHeight?: number;
}

/**
 * Rendu vectoriel réaliste d'un module centré en (0, 0) en coordonnées millimètres.
 */
export const ModuleHardwareBody: React.FC<ModuleHardwareBodyProps> = ({
  moduleId,
  idPrefix = 'hw',
  showTileBacking = false,
  backlit = true,
  tileWidth = 34,
  tileHeight = 34,
  customShape = 'circle',
  customWidth = 12,
  customHeight = 12,
}) => {
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;

  return (
    <g>
      {/* Tuile modulaire anodisée noire Switchology (1×1, 1×2, 1×3 ou 2×2) */}
      {showTileBacking && (
        <g>
          <rect
            x={-halfW + 0.55}
            y={-halfH + 0.55}
            width={tileWidth - 1.1}
            height={tileHeight - 1.1}
            rx={2.1}
            fill={`url(#${idPrefix}-tile-bg)`}
            stroke="#323d4f"
            strokeWidth={0.45}
          />
          <rect
            x={-halfW + 1.25}
            y={-halfH + 1.25}
            width={tileWidth - 2.5}
            height={tileHeight - 2.5}
            rx={1.5}
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth={0.3}
          />
        </g>
      )}

      {moduleId === 'large-toggle' && (
        <ToggleNutAndBat cx={0} cy={0} scale={1.0} idPrefix={idPrefix} />
      )}

      {moduleId === 'dual-toggle' && (
        <g>
          <ToggleNutAndBat cx={-8.75} cy={0} scale={0.62} idPrefix={idPrefix} />
          <ToggleNutAndBat cx={8.75} cy={0} scale={0.62} idPrefix={idPrefix} />
        </g>
      )}

      {moduleId === 'guarded-toggle' && (
        <g>
          <ToggleNutAndBat cx={0} cy={2} scale={0.92} idPrefix={idPrefix} />
          <g filter={`url(#${idPrefix}-shadow)`}>
            {/* Charnière métal basse */}
            <rect
              x={-6.4}
              y={8.4}
              width={12.8}
              height={4.2}
              rx={1}
              fill="#1b222e"
              stroke="#475569"
              strokeWidth={0.35}
            />
            <line x1={-6.6} y1={10.5} x2={6.6} y2={10.5} stroke="#cbd5e1" strokeWidth={0.95} />
            {/* Capot rouge translucide aviation */}
            <path
              d="M -6.9 9.2 L -7.7 -9.8 Q -7.7 -13.4 -4.2 -13.4 L 4.2 -13.4 Q 7.7 -13.4 7.7 -9.8 L 6.9 9.2 Z"
              fill={`url(#${idPrefix}-guard-red)`}
              fillOpacity={0.84}
              stroke="#fca5a5"
              strokeWidth={0.42}
            />
            {/* Reflet brillant supérieur */}
            <rect
              x={-4.8}
              y={-11.4}
              width={9.6}
              height={17.8}
              rx={2.1}
              fill="rgba(255,255,255,0.12)"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth={0.3}
            />
            {/* Stries de préhension */}
            {[-9.8, -8.3, -6.8].map((yPos) => (
              <line
                key={yPos}
                x1={-4.6}
                y1={yPos}
                x2={4.6}
                y2={yPos}
                stroke="rgba(0,0,0,0.38)"
                strokeWidth={0.65}
              />
            ))}
          </g>
        </g>
      )}

      {moduleId === 'key-single' && (
        <SwitchologyKeycap cx={0} cy={0} w={15.0} h={15.0} r={1.3} backlit={backlit} idPrefix={idPrefix} />
      )}

      {moduleId === 'small-keys-1' && (
        <g>
          <SwitchologyKeycap cx={-8.75} cy={-8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
        </g>
      )}

      {moduleId === 'small-keys-2' && (
        <g>
          <SwitchologyKeycap cx={-8.75} cy={-8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={8.75} cy={-8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
        </g>
      )}

      {moduleId === 'small-keys-3-compact' && (
        <g>
          <SwitchologyKeycap cx={-8.75} cy={-8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={8.75} cy={-8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={-8.75} cy={8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
        </g>
      )}

      {moduleId === 'small-keys-3' && (
        <g>
          <SwitchologyKeycap cx={0} cy={-19} w={15.0} h={15.0} r={1.3} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={0} cy={0} w={15.0} h={15.0} r={1.3} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={0} cy={19} w={15.0} h={15.0} r={1.3} backlit={backlit} idPrefix={idPrefix} />
        </g>
      )}

      {moduleId === 'small-keys-4' && (
        <g>
          <SwitchologyKeycap cx={-8.75} cy={-8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={8.75} cy={-8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={-8.75} cy={8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
          <SwitchologyKeycap cx={8.75} cy={8.75} w={9.0} h={9.0} r={1.0} backlit={backlit} idPrefix={idPrefix} />
        </g>
      )}

      {moduleId === 'keymatrix-3x3' && (
        <g>
          {[-19, 0, 19].map((dy) =>
            [-19, 0, 19].map((dx) => (
              <SwitchologyKeycap
                key={`${dx}-${dy}`}
                cx={dx}
                cy={dy}
                w={15.0}
                h={15.0}
                r={1.3}
                backlit={backlit}
                idPrefix={idPrefix}
              />
            ))
          )}
        </g>
      )}

      {moduleId === 'push-button-16' && (
        <RedPushButton cx={0} cy={0} idPrefix={idPrefix} />
      )}

      {moduleId === 'push-button-dual' && (
        <g>
          <RedPushButton cx={0} cy={-8.2} idPrefix={idPrefix} />
          <RedPushButton cx={0} cy={8.2} idPrefix={idPrefix} />
        </g>
      )}

      {moduleId === 'rotary-encoder' && (
        <g filter={`url(#${idPrefix}-shadow)`}>
          {/* Bouton moleté Ø 15.0 mm (r = 7.5 mm) */}
          <circle cx={0} cy={0} r={7.5} fill="#0f141c" stroke="#334155" strokeWidth={0.35} />
          <path
            d={knurledKnobPath(7.3, 6.6, 22)}
            fill="#1e242e"
            stroke="#475569"
            strokeWidth={0.3}
          />
          <circle cx={0} cy={0} r={5.8} fill={`url(#${idPrefix}-knob-top)`} stroke="#64748b" strokeWidth={0.4} />
          <circle cx={0} cy={0} r={4.4} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={0.3} />
          <rect x={-0.6} y={-5.5} width={1.2} height={3.0} rx={0.35} fill="#f8fafc" />
        </g>
      )}

      {moduleId === 'dual-encoder' && (
        <g filter={`url(#${idPrefix}-shadow)`}>
          {/* Double encodeur coaxial Ø 18.0 mm (r = 9.0 mm) */}
          <path
            d={knurledKnobPath(9.0, 8.3, 24)}
            fill="#1a202a"
            stroke="#475569"
            strokeWidth={0.3}
          />
          <circle cx={0} cy={0} r={7.6} fill={`url(#${idPrefix}-knob-top)`} stroke="#64748b" strokeWidth={0.38} />
          {/* Collerette alu intermédiaire */}
          <circle cx={0} cy={0} r={5.6} fill={`url(#${idPrefix}-chrome)`} stroke="#1e293b" strokeWidth={0.32} />
          {/* Petit bouton coaxial interne */}
          <path
            d={knurledKnobPath(4.9, 4.4, 18)}
            fill="#171d26"
            stroke="#475569"
            strokeWidth={0.28}
          />
          <circle cx={0} cy={0} r={3.8} fill={`url(#${idPrefix}-dark-metal)`} stroke="#94a3b8" strokeWidth={0.32} />
          {/* Poussoir central */}
          <circle cx={0} cy={0} r={1.8} fill="#11161f" stroke="#475569" strokeWidth={0.25} />
          <rect x={-0.45} y={-3.6} width={0.9} height={1.8} rx={0.28} fill="#f8fafc" />
        </g>
      )}

      {moduleId === 'rotary-selector' && (
        <g filter={`url(#${idPrefix}-shadow)`}>
          {/* Sélecteur rotatif Ø 18.5 mm (r = 9.25 mm) */}
          <circle cx={0} cy={0} r={8.0} fill={`url(#${idPrefix}-dark-metal)`} stroke="#475569" strokeWidth={0.42} />
          <path
            d="M -2.5 7.6 L -3.0 -3.0 L -1.4 -9.2 L 1.4 -9.2 L 3.0 -3.0 L 2.5 7.6 Z"
            fill="#1e2530"
            stroke="#64748b"
            strokeWidth={0.38}
          />
          <rect x={-0.7} y={-8.6} width={1.4} height={6.8} rx={0.38} fill="#f8fafc" />
          <circle cx={0} cy={2.2} r={1.6} fill="#334155" stroke="#94a3b8" strokeWidth={0.28} />
        </g>
      )}

      {moduleId === 'rotary-analog' && (
        <g filter={`url(#${idPrefix}-shadow)`}>
          {/* Potentiomètre rotatif Ø 16.0 mm (r = 8.0 mm) */}
          <circle cx={0} cy={0} r={8.0} fill="#161c26" stroke="#475569" strokeWidth={0.38} />
          <circle cx={0} cy={0} r={6.6} fill={`url(#${idPrefix}-knob-top)`} stroke="#64748b" strokeWidth={0.42} />
          <circle cx={0} cy={0} r={5.0} fill="#1a202a" stroke="rgba(255,255,255,0.14)" strokeWidth={0.32} />
          <rect x={-0.7} y={-7.3} width={1.4} height={4.6} rx={0.38} fill="#f8fafc" />
        </g>
      )}

      {moduleId === 'mini-joystick' && (
        <g filter={`url(#${idPrefix}-shadow)`}>
          <circle cx={0} cy={0} r={11.6} fill="#0c1016" stroke="#334155" strokeWidth={0.45} />
          <circle cx={0} cy={0} r={9.7} fill="none" stroke="#1e293b" strokeWidth={0.85} />
          <circle cx={0} cy={0} r={7.9} fill={`url(#${idPrefix}-dark-metal)`} stroke="#64748b" strokeWidth={0.45} />
          <circle cx={0} cy={0} r={5.4} fill="#131820" stroke="#334155" strokeWidth={0.4} />
          <rect x={-0.55} y={-7.2} width={1.1} height={2.2} rx={0.3} fill="#94a3b8" />
          <rect x={-0.55} y={5.0} width={1.1} height={2.2} rx={0.3} fill="#94a3b8" />
          <rect x={-7.2} y={-0.55} width={2.2} height={1.1} rx={0.3} fill="#94a3b8" />
          <rect x={5.0} y={-0.55} width={2.2} height={1.1} rx={0.3} fill="#94a3b8" />
          <circle cx={0} cy={0} r={1.8} fill="#1e293b" stroke="#475569" strokeWidth={0.3} />
        </g>
      )}

      {moduleId === 'lever-module' && (
        <g>
          {/* Fente rectangulaire centrée 9.0 × 36.0 mm */}
          <rect
            x={-4.5}
            y={-18.0}
            width={9.0}
            height={36.0}
            rx={0.6}
            fill="#070a0f"
            stroke="#334155"
            strokeWidth={0.45}
          />
          <rect x={-2.2} y={-16.2} width={4.4} height={32.4} rx={0.4} fill="#020408" />
          {/* Repères de positions le long de la fente */}
          {[-14, 0, 14].map((gy) => (
            <line key={gy} x1={5.5} y1={gy} x2={8.2} y2={gy} stroke="#64748b" strokeWidth={0.5} />
          ))}
          {/* Tige métallique du levier */}
          <rect
            x={-1.6}
            y={-11.5}
            width={3.2}
            height={11.5}
            rx={0.6}
            fill={`url(#${idPrefix}-bat)`}
            stroke="#475569"
            strokeWidth={0.3}
          />
          {/* Poignée horizontale ergonomique du levier */}
          <g transform="translate(0 -11.5)" filter={`url(#${idPrefix}-shadow)`}>
            <rect
              x={-8.0}
              y={-3.8}
              width={16.0}
              height={7.6}
              rx={2.2}
              fill={`url(#${idPrefix}-fader-cap)`}
              stroke="#64748b"
              strokeWidth={0.45}
            />
            <line x1={-6.2} y1={-1.6} x2={6.2} y2={-1.6} stroke="#0b0f16" strokeWidth={0.5} />
            <line x1={-6.2} y1={1.6} x2={6.2} y2={1.6} stroke="#0b0f16" strokeWidth={0.5} />
            <rect x={-6.4} y={-0.55} width={12.8} height={1.1} rx={0.4} fill="#f8fafc" />
          </g>
        </g>
      )}

      {moduleId === 'slider-vertical' && (
        <g>
          {/* Rail encastré longue course (3 emplacements) */}
          <rect x={-4.6} y={-42} width={9.2} height={84} rx={2.8} fill="#0a0d12" stroke="#334155" strokeWidth={0.5} />
          <rect x={-1.4} y={-38} width={2.8} height={76} rx={1.2} fill="#020408" />
          {/* Graduations de précision le long de la course */}
          {[-36, -27, -18, -9, 0, 9, 18, 27, 36].map((gy) => {
            const major = gy % 18 === 0;
            const len = major ? 3.2 : 1.9;
            return (
              <g key={gy} stroke={major ? '#94a3b8' : '#475569'} strokeWidth={major ? 0.55 : 0.35}>
                <line x1={-5.8 - len} y1={gy} x2={-5.8} y2={gy} />
                <line x1={5.8} y1={gy} x2={5.8 + len} y2={gy} />
              </g>
            );
          })}
          {/* Curseur fader ergonomique strié */}
          <g transform="translate(0 -8)" filter={`url(#${idPrefix}-shadow)`}>
            <rect x={-6.8} y={-5.2} width={13.6} height={10.4} rx={1.4} fill={`url(#${idPrefix}-fader-cap)`} stroke="#64748b" strokeWidth={0.45} />
            <line x1={-5.5} y1={-2.5} x2={5.5} y2={-2.5} stroke="#0b0f16" strokeWidth={0.55} />
            <line x1={-5.5} y1={2.5} x2={5.5} y2={2.5} stroke="#0b0f16" strokeWidth={0.55} />
            <rect x={-5.8} y={-0.65} width={11.6} height={1.3} rx={0.4} fill="#f8fafc" />
          </g>
        </g>
      )}

      {moduleId === 'dummy-blank' && (
        <g>
          {/* Cache plein noir mat avec motif discret en croix/texture */}
          <rect
            x={-11.5}
            y={-11.5}
            width={23}
            height={23}
            rx={1.5}
            fill="none"
            stroke="rgba(148,163,184,0.08)"
            strokeWidth={0.35}
          />
        </g>
      )}

      {moduleId === 'custom-cutout' && (
        <g>
          {customShape === 'circle' ? (
            <circle
              cx={0}
              cy={0}
              r={customWidth / 2}
              fill="#070a0f"
              stroke="#38bdf8"
              strokeWidth={0.5}
              strokeDasharray="1.5 1"
            />
          ) : (
            <rect
              x={-customWidth / 2}
              y={-customHeight / 2}
              width={customWidth}
              height={customHeight}
              rx={customShape === 'slot' ? Math.min(customWidth, customHeight) / 2 : 1}
              fill="#070a0f"
              stroke="#38bdf8"
              strokeWidth={0.5}
              strokeDasharray="1.5 1"
            />
          )}
        </g>
      )}
    </g>
  );
};

/**
 * Miniature autonome utilisable dans le catalogue de modules (LeftSidebar)
 * S'adapte automatiquement aux modules multi-emplacements (1×2, 1×3, 2×2).
 */
export const ModuleThumbnail: React.FC<{ moduleId: string }> = ({ moduleId }) => {
  const prefix = `thumb-${moduleId}`;
  const def = getModuleDef(moduleId);
  const tw = def.colSpan * 35.5;
  const th = def.rowSpan * 35.5;
  const maxDim = Math.max(tw, th) + 4;
  return (
    <svg
      width={40}
      height={40}
      viewBox={`${-maxDim / 2} ${-maxDim / 2} ${maxDim} ${maxDim}`}
      style={{
        flexShrink: 0,
        borderRadius: 6,
        background: '#0e131b',
        border: '1px solid #263142',
      }}
    >
      <ModuleHardwareDefs idPrefix={prefix} />
      <ModuleHardwareBody
        moduleId={moduleId}
        idPrefix={prefix}
        showTileBacking={true}
        backlit={true}
        tileWidth={tw}
        tileHeight={th}
      />
    </svg>
  );
};
