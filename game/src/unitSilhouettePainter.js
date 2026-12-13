/** Distinct 2.5D isometric unit silhouettes, faction rings, facing chevrons, and HP/forecast bars. */

export function drawClassEmblem(ctx, classId, team, cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const primary = team === 'hero' ? '#2563eb' : '#dc2626';
  const trim = team === 'hero' ? '#fbbf24' : '#fdba74';
  const steel = '#cbd5e1';

  ctx.fillStyle = primary;
  if (classId === 'ballista') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-11, -4, 22, 7);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.quadraticCurveTo(0, -17, 14, -10);
    ctx.stroke();
    ctx.strokeStyle = '#f87171';
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.lineTo(12, -14);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-8, 7);
    ctx.lineTo(-6, -14);
    ctx.lineTo(6, -14);
    ctx.lineTo(8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    if (classId === 'bulwark') {
      ctx.fillRect(-9, -12, 16, 17);
      ctx.strokeRect(-9, -12, 16, 17);
    } else if (classId === 'arbalest') {
      ctx.beginPath();
      ctx.arc(0, -4, 11, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (classId === 'arcanist') {
      ctx.beginPath();
      ctx.moveTo(8, 8);
      ctx.lineTo(8, -22);
      ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(8, -22, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (classId === 'lancer') {
      ctx.strokeStyle = steel;
      ctx.beginPath();
      ctx.moveTo(-10, 8);
      ctx.lineTo(13, -24);
      ctx.stroke();
      ctx.fillStyle = trim;
      ctx.fillRect(9, -19, 8, 5);
    } else if (classId === 'warden') {
      ctx.beginPath();
      ctx.moveTo(-5, -18);
      ctx.lineTo(-10, -27);
      ctx.moveTo(5, -18);
      ctx.lineTo(10, -27);
      ctx.stroke();
    } else {
      ctx.strokeStyle = steel;
      ctx.beginPath();
      ctx.moveTo(7, 8);
      ctx.lineTo(10, -22);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function paintIsometricUnitSilhouette(
  ctx,
  unit,
  sx,
  sy,
  { isSelected, isActiveTurn, isHovered, forecast, elapsed, isoScale = 1 },
) {
  if (!unit.alive) return;
  const bob = Math.sin(elapsed * 3.1 + unit.x * 0.9 + unit.y * 0.5) * 1.6;
  const isHero = unit.team === 'hero';
  const factionLight = isHero ? '#93c5fd' : '#fca5a5';
  const scale = (unit.classId === 'warden' ? 1.24 : unit.classId === 'ballista' ? 1.12 : 1.0) * isoScale;

  ctx.save();
  ctx.translate(sx, sy);

  ctx.fillStyle = 'rgba(10, 12, 16, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 21 * scale, 10.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isActiveTurn || isSelected) {
    const pulse = 1 + Math.sin(elapsed * 6) * 0.06;
    ctx.strokeStyle = isActiveTurn ? '#fbbf24' : '#38bdf8';
    ctx.lineWidth = isActiveTurn ? 3 : 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 24 * scale * pulse, 12.5 * scale * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = isHovered ? '#fde047' : factionLight;
  ctx.fillStyle = isHero ? 'rgba(37, 99, 235, 0.28)' : 'rgba(220, 38, 38, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 2, 18 * scale, 9.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const fdx = unit.facing?.dx ?? (isHero ? 1 : -1);
  const fdy = unit.facing?.dy ?? 0;
  const isoFx = (fdx - fdy) * 0.85;
  const isoFy = (fdx + fdy) * 0.44;
  const len = Math.hypot(isoFx, isoFy) || 1;
  const nx = isoFx / len;
  const ny = isoFy / len;
  ctx.fillStyle = isHero ? '#fde047' : '#fca5a5';
  ctx.beginPath();
  ctx.moveTo(nx * 24 * scale, 2 + ny * 13 * scale);
  ctx.lineTo(nx * 16 * scale - ny * 5, 2 + ny * 9 * scale + nx * 3.5);
  ctx.lineTo(nx * 16 * scale + ny * 5, 2 + ny * 9 * scale - nx * 3.5);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(0, -14 * scale + bob);
  ctx.scale(scale, scale);
  if (unit.hitFlash > 0) {
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
  }
  paintFullClassBody(ctx, unit, isHero);
  ctx.restore();

  if (unit.statuses.guard || unit.statuses.overwatch || unit.statuses.burn > 0 || unit.statuses.pinned > 0) {
    const tag = unit.statuses.guard ? 'GUARD' : unit.statuses.overwatch ? 'WATCH' : unit.statuses.burn > 0 ? 'BURN' : 'PIN';
    ctx.fillStyle = unit.statuses.burn > 0 ? '#ea580c' : unit.statuses.pinned > 0 ? '#a855f7' : '#0284c7';
    ctx.fillRect(-18, -57 * scale, 36, 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 8px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tag, 0, -48.5 * scale);
  }

  const barW = Math.round(42 * scale);
  const barH = 7;
  const barX = -barW / 2;
  const barY = -48 * scale + bob * 0.4;

  ctx.fillStyle = 'rgba(15, 19, 28, 0.92)';
  ctx.fillRect(barX - 1.5, barY - 1.5, barW + 3, barH + 3);
  ctx.strokeStyle = isHero ? '#93c5fd' : '#fca5a5';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX - 1.5, barY - 1.5, barW + 3, barH + 3);

  const hpRatio = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
  const fillW = Math.round(barW * hpRatio);
  ctx.fillStyle = isHero ? '#22c55e' : '#ef4444';
  ctx.fillRect(barX, barY, fillW, barH);

  if (forecast?.valid && forecast.target?.id === unit.id && forecast.totalDmg > 0) {
    const dmgW = Math.max(3, Math.round(barW * Math.min(hpRatio, forecast.totalDmg / unit.maxHp)));
    const pulseAlpha = 0.55 + Math.sin(elapsed * 12) * 0.45;
    ctx.fillStyle = `rgba(253, 224, 71, ${pulseAlpha.toFixed(2)})`;
    ctx.fillRect(barX + Math.max(0, fillW - dmgW), barY, dmgW, barH);
  }

  if (unit.shield > 0) {
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(barX, barY - 4, Math.min(barW, Math.round((unit.shield / 10) * barW)), 3);
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(15, 19, 28, 0.95)';
  ctx.lineWidth = 3;
  const hpText = unit.shield > 0 ? `${unit.hp}+${unit.shield}` : `${unit.hp}`;
  ctx.strokeText(hpText, 0, barY - 5);
  ctx.fillText(hpText, 0, barY - 5);
  ctx.restore();
}

function paintFullClassBody(ctx, unit, isHero) {
  const c = unit.classId;
  const robe = isHero ? '#1e40af' : '#991b1b';
  const trim = isHero ? '#fbbf24' : '#fdba74';
  const steel = '#e2e8f0';

  if (c === 'ballista') {
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.moveTo(-16, 4); ctx.lineTo(14, -4); ctx.lineTo(16, 5); ctx.lineTo(-14, 12); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2; ctx.stroke();
    for (const [wx, wy] of [[-10, 10], [8, 6]]) {
      ctx.fillStyle = '#451a03'; ctx.beginPath(); ctx.arc(wx, wy, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d97706'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.strokeStyle = steel; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(-18, -11); ctx.quadraticCurveTo(0, -21, 14, -14); ctx.stroke();
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(8, -1); ctx.lineTo(-18, -12); ctx.stroke();
    return;
  }

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-6, 4, 5, 11);
  ctx.fillRect(1, 4, 5, 11);
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(-10, 7); ctx.lineTo(-8, -11); ctx.lineTo(8, -11); ctx.lineTo(10, 7); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = trim; ctx.lineWidth = 1.4; ctx.stroke();

  if (c === 'bulwark') {
    ctx.fillStyle = steel; ctx.beginPath(); ctx.arc(0, -17, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(-4, -23); ctx.lineTo(0, -30); ctx.lineTo(4, -23); ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath(); ctx.moveTo(1, -13); ctx.lineTo(15, -10); ctx.lineTo(14, 9); ctx.lineTo(6, 15); ctx.lineTo(-1, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = trim; ctx.fillRect(5, -6, 4, 10);
  } else if (c === 'arbalest') {
    ctx.fillStyle = '#0f766e';
    ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(-16, -2); ctx.lineTo(-7, -14); ctx.lineTo(0, -11); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath(); ctx.moveTo(-7, -13); ctx.lineTo(0, -26); ctx.lineTo(7, -13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(8, -6, 11, -1.1, 1.1); ctx.stroke();
    ctx.strokeStyle = steel; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(20, -6); ctx.stroke();
  } else if (c === 'arcanist') {
    ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.arc(0, -17, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e3a8a'; ctx.beginPath(); ctx.moveTo(-7, -19); ctx.lineTo(0, -28); ctx.lineTo(7, -19); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(11, 12); ctx.lineTo(13, -25); ctx.stroke();
    ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(13, -27, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(13, -27, 2.8, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'lancer') {
    ctx.fillStyle = steel; ctx.beginPath(); ctx.arc(0, -17, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(-6, -18); ctx.lineTo(-13, -25); ctx.lineTo(-3, -21); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-11, 10); ctx.lineTo(17, -30); ctx.stroke();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(12, -23); ctx.lineTo(24, -19); ctx.lineTo(15, -15); ctx.fill();
  } else if (c === 'warden') {
    ctx.fillStyle = '#78350f'; ctx.beginPath(); ctx.arc(0, -18, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(-5, -21); ctx.quadraticCurveTo(-15, -28, -11, -34); ctx.moveTo(5, -21); ctx.quadraticCurveTo(15, -28, 11, -34); ctx.stroke();
    ctx.strokeStyle = steel; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-14, 11); ctx.lineTo(-14, -24); ctx.stroke();
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(-14, -17, 8, Math.PI * 0.6, Math.PI * 1.4); ctx.arc(-14, -17, 8, -Math.PI * 0.4, Math.PI * 0.4); ctx.fill();
  } else if (c === 'shieldbearer') {
    ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.arc(0, -16, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#991b1b'; ctx.fillRect(-14, -12, 16, 23);
    ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.strokeRect(-14, -12, 16, 23);
  } else if (c === 'sapper') {
    ctx.fillStyle = '#b45309'; ctx.beginPath(); ctx.arc(0, -16, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(-10, -5, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(-10, -8, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (c === 'skirmisher') {
    ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.moveTo(-7, -11); ctx.lineTo(0, -23); ctx.lineTo(7, -11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-11, -13, 6, 0, Math.PI * 1.5); ctx.stroke();
  } else {
    ctx.fillStyle = steel; ctx.beginPath(); ctx.arc(0, -16, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = steel; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-10, 11); ctx.lineTo(-14, -27); ctx.stroke();
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(-14, -26); ctx.lineTo(-22, -22); ctx.lineTo(-14, -15); ctx.closePath(); ctx.fill();
  }
}
