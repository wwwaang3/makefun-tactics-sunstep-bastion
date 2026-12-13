/** 2.5D sunlit isometric board renderer with biome palettes, cliffs, cover, and non-occluding range contours. */
import { tileKey } from './gridPathfinder.js';
import { paintIsometricUnitSilhouette } from './unitSilhouettePainter.js';

export class IsometricBoardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.tileW = 88;
    this.tileH = 44;
    this.elevStep = 17;
    this.originX = 640;
    this.originY = 170;
    this.width = 1280;
    this.height = 720;
  }

  configureLayout(map, vw, vh) {
    this.width = vw;
    this.height = vh;
    const span = map.width + map.height;
    const availW = vw - 140;
    const availH = vh - 178;
    const twByW = Math.floor((availW * 2) / span);
    const twByH = Math.floor(((availH - 58) * 4) / span);
    this.tileW = Math.max(66, Math.min(96, Math.min(twByW, twByH)));
    this.tileH = Math.round(this.tileW * 0.5);
    this.elevStep = Math.round(this.tileH * 0.39);
    this.originX = Math.round(vw / 2 + ((map.height - map.width) * this.tileW) / 4);
    this.originY = Math.round(74 + (availH - (span * this.tileH) / 2) / 2 + 24);
  }

  tileToScreen(x, y, h = 0) {
    return {
      x: this.originX + (x - y) * (this.tileW / 2),
      y: this.originY + (x + y) * (this.tileH / 2) - h * this.elevStep,
    };
  }

  screenToTile(px, py, tiles) {
    if (!tiles?.length) return null;
    const candidates = tiles.flat().sort((a, b) => (b.x + b.y) - (a.x + a.y) || b.height - a.height);
    const hw = this.tileW / 2;
    const hh = this.tileH / 2;
    for (const tile of candidates) {
      const c = this.tileToScreen(tile.x, tile.y, tile.height);
      if (Math.abs(px - c.x) / hw + Math.abs(py - c.y) / hh <= 1.02) return { x: tile.x, y: tile.y };
    }
    return null;
  }

  render(state, elapsed, camera) {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    const vw = Math.max(640, Math.round(rect.width || 1280));
    const vh = Math.max(400, Math.round(rect.height || 720));
    if (this.canvas.width !== Math.round(vw * dpr) || this.canvas.height !== Math.round(vh * dpr)) {
      this.canvas.width = Math.round(vw * dpr);
      this.canvas.height = Math.round(vh * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const map = state.operation;
    this.configureLayout(map, vw, vh);
    const biome = map.biome;

    const bg = ctx.createLinearGradient(0, 0, 0, vh);
    bg.addColorStop(0, biome.skyTop);
    bg.addColorStop(1, biome.skyBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    const sunGlow = ctx.createRadialGradient(vw * 0.25, vh * 0.16, 20, vw * 0.25, vh * 0.16, vw * 0.65);
    sunGlow.addColorStop(0, `${biome.accent}24`);
    sunGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, vw, vh);

    ctx.save();
    ctx.translate(camera?.offsetX ?? 0, camera?.offsetY ?? 0);

    const orderedTiles = state.tiles.flat().sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.x - b.x);
    for (const tile of orderedTiles) this.drawTerrainTile(ctx, tile, biome, elapsed);
    this.drawRangeOverlays(ctx, state, elapsed);
    this.drawPathsAndAimArc(ctx, state, elapsed);

    const activeUnit = state.turnOrder.getActiveUnit(state.units);
    for (const tile of orderedTiles) {
      if (tile.cover !== 'none') this.drawCoverProp(ctx, tile, biome);
      const occ = state.units.find((u) => u.alive && u.x === tile.x && u.y === tile.y);
      if (occ) {
        const pos = this.tileToScreen(occ.visualX + occ.lungeX, occ.visualY + occ.lungeY, tile.height);
        paintIsometricUnitSilhouette(ctx, occ, pos.x, pos.y, {
          isSelected: occ.id === state.selectedHeroId,
          isActiveTurn: activeUnit?.id === occ.id,
          isHovered: state.hoverTile?.x === tile.x && state.hoverTile?.y === tile.y,
          forecast: state.activeForecast,
          elapsed,
          isoScale: this.tileW / 88,
        });
      }
    }

    this.drawVfxAndCallouts(ctx, state, elapsed);
    ctx.restore();
    ctx.restore();
  }

  poly(ctx, pts, fill, stroke, lw = 1) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  drawDiamondPath(ctx, cx, cy, inset = 0) {
    const hw = this.tileW / 2 - inset;
    const hh = this.tileH / 2 - inset * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - hh);
    ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx, cy + hh);
    ctx.lineTo(cx - hw, cy);
    ctx.closePath();
  }

  drawTerrainTile(ctx, tile, biome, elapsed) {
    const hw = this.tileW / 2;
    const hh = this.tileH / 2;
    const top = this.tileToScreen(tile.x, tile.y, tile.height);

    if (tile.surface === 'chasm') {
      this.drawDiamondPath(ctx, top.x, top.y);
      ctx.fillStyle = '#090912';
      ctx.fill();
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      this.poly(ctx, [[top.x - hw, top.y], [top.x, top.y + hh], [top.x, top.y + hh + 14], [top.x - hw, top.y + 14]], '#17152b');
      return;
    }

    const baseD = 16 + tile.height * this.elevStep;
    this.poly(ctx, [[top.x - hw, top.y], [top.x, top.y + hh], [top.x, top.y + hh + baseD], [top.x - hw, top.y + baseD]], biome.cliffLeft);
    this.poly(ctx, [[top.x, top.y + hh], [top.x + hw, top.y], [top.x + hw, top.y + baseD], [top.x, top.y + hh + baseD]], biome.cliffRight);

    ctx.strokeStyle = biome.mortar;
    ctx.lineWidth = 1;
    for (let d = this.elevStep; d < baseD - 2; d += this.elevStep) {
      ctx.beginPath();
      ctx.moveTo(top.x - hw, top.y + d);
      ctx.lineTo(top.x, top.y + hh + d);
      ctx.lineTo(top.x + hw, top.y + d);
      ctx.stroke();
    }

    this.drawDiamondPath(ctx, top.x, top.y);
    ctx.fillStyle = biome.tileTop[Math.min(3, tile.height)];
    ctx.fill();
    ctx.strokeStyle = biome.tileEdge;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    if (tile.height > 0) {
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(top.x - hw + 1, top.y);
      ctx.lineTo(top.x, top.y - hh + 1);
      ctx.lineTo(top.x + hw - 1, top.y);
      ctx.stroke();
    }

    if (tile.surface === 'water') {
      this.drawDiamondPath(ctx, top.x, top.y, 4);
      ctx.fillStyle = 'rgba(14, 148, 178, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      const wave = Math.sin(elapsed * 3.4 + tile.x * 1.1 + tile.y) * 3;
      ctx.strokeStyle = 'rgba(207, 250, 254, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(top.x - 14, top.y + wave * 0.25);
      ctx.quadraticCurveTo(top.x, top.y - 4 + wave * 0.4, top.x + 14, top.y + wave * 0.25);
      ctx.stroke();
    } else if (tile.surface === 'oil') {
      this.drawDiamondPath(ctx, top.x, top.y, 5);
      ctx.fillStyle = '#181524';
      ctx.fill();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.36)';
      ctx.beginPath();
      ctx.ellipse(top.x - 6, top.y - 2, 10, 4.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (tile.surface === 'fire') {
      this.drawDiamondPath(ctx, top.x, top.y, 4);
      ctx.fillStyle = 'rgba(234, 88, 12, 0.85)';
      ctx.fill();
      for (let i = -1; i <= 1; i++) {
        const flick = Math.sin(elapsed * 9 + i * 2 + tile.x) * 3;
        this.poly(ctx, [[top.x + i * 10 - 5, top.y + 3], [top.x + i * 10, top.y - 13 - flick], [top.x + i * 10 + 5, top.y + 3]], i === 0 ? '#fde047' : '#fb923c');
      }
    }

    if (tile.height >= 2 && tile.cover === 'none' && tile.surface === 'stone') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.font = '700 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`H${tile.height}`, top.x, top.y + 3);
    }
  }

  drawRangeOverlays(ctx, state, elapsed) {
    const activeHero = state.turnOrder.getActiveUnit(state.units);
    const showHero = state.turnOrder.phase === 'hero_turn' && activeHero?.team === 'hero';

    if (state.showEnemyThreat || state.turnOrder.phase === 'enemy_turn') {
      const threatSet = state.enemyThreatMap?.dangerKeys;
      if (threatSet?.size) {
        this.drawContiguousOverlay(ctx, state.tiles, threatSet, 'rgba(244, 63, 94, 0.13)', 'rgba(251, 113, 133, 0.78)', 1.9);
      }
      for (const siege of state.enemyThreatMap?.siegeLines ?? []) {
        const hFrom = state.tiles[siege.from.y]?.[siege.from.x]?.height ?? 0;
        const pFrom = this.tileToScreen(siege.from.x, siege.from.y, hFrom);
        const last = siege.tiles[siege.tiles.length - 1];
        const hTo = state.tiles[last.y]?.[last.x]?.height ?? 0;
        const pTo = this.tileToScreen(last.x, last.y, hTo);
        for (let i = 0; i < siege.tiles.length; i++) {
          const pt = siege.tiles[i];
          const t = state.tiles[pt.y]?.[pt.x];
          if (!t) continue;
          const c = this.tileToScreen(pt.x, pt.y, t.height);
          const pulse = 0.28 + Math.sin(elapsed * 6 + i) * 0.08;
          this.drawDiamondPath(ctx, c.x, c.y, 4);
          ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
          ctx.fill();
          ctx.strokeStyle = '#fda4af';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.save();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 3.6;
        ctx.setLineDash([10, 6]);
        ctx.lineDashOffset = elapsed * 36;
        ctx.beginPath();
        ctx.moveTo(pFrom.x, pFrom.y - 14);
        ctx.lineTo(pTo.x, pTo.y - 8);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (!showHero) return;
    if (!activeHero.hasMoved && state.reachable?.size) {
      this.drawContiguousOverlay(ctx, state.tiles, new Set(state.reachable.keys()), 'rgba(56, 189, 248, 0.14)', '#38bdf8', 2.3);
    }
    if (state.attackRangeKeys?.size) {
      this.drawContiguousOverlay(ctx, state.tiles, state.attackRangeKeys, 'rgba(245, 158, 11, 0.12)', '#fbbf24', 2.0);
    }
    if (state.hoverTile) {
      const ht = state.tiles[state.hoverTile.y]?.[state.hoverTile.x];
      if (ht) {
        const c = this.tileToScreen(ht.x, ht.y, ht.height);
        this.drawDiamondPath(ctx, c.x, c.y, 2);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }
  }

  drawContiguousOverlay(ctx, tiles, keySet, fillColor, strokeColor, lineWidth) {
    const hw = this.tileW / 2;
    const hh = this.tileH / 2;
    const edges = [
      [0, -1, 0, -hh, hw, 0],
      [1, 0, hw, 0, 0, hh],
      [0, 1, 0, hh, -hw, 0],
      [-1, 0, -hw, 0, 0, -hh],
    ];
    for (const k of keySet) {
      const [x, y] = k.split(',').map(Number);
      const t = tiles[y]?.[x];
      if (!t || t.surface === 'chasm') continue;
      const c = this.tileToScreen(x, y, t.height);
      this.drawDiamondPath(ctx, c.x, c.y, 1);
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth;
      for (const [dx, dy, x1, y1, x2, y2] of edges) {
        if (!keySet.has(tileKey(x + dx, y + dy))) {
          ctx.beginPath();
          ctx.moveTo(c.x + x1, c.y + y1);
          ctx.lineTo(c.x + x2, c.y + y2);
          ctx.stroke();
        }
      }
    }
  }

  drawPathsAndAimArc(ctx, state, elapsed) {
    if (state.previewPath?.length > 1) {
      ctx.save();
      const pts = state.previewPath.map((p) => this.tileToScreen(p.x, p.y, state.tiles[p.y]?.[p.x]?.height ?? 0));
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.8;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -elapsed * 26;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const pt of pts.slice(1)) {
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      const dest = pts[pts.length - 1];
      this.drawDiamondPath(ctx, dest.x, dest.y, 5);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    const fc = state.activeForecast;
    if (fc?.valid && fc.target && fc.target.id !== fc.attacker.id) {
      const fromPt = this.tileToScreen(fc.vantageTile.x, fc.vantageTile.y, state.tiles[fc.vantageTile.y]?.[fc.vantageTile.x]?.height ?? 0);
      const toPt = this.tileToScreen(fc.target.x, fc.target.y, state.tiles[fc.target.y]?.[fc.target.x]?.height ?? 0);
      ctx.save();
      ctx.strokeStyle = fc.lethal ? '#fde047' : '#fbbf24';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([8, 5]);
      ctx.lineDashOffset = -elapsed * 32;
      ctx.beginPath();
      ctx.moveTo(fromPt.x, fromPt.y - 16);
      ctx.quadraticCurveTo((fromPt.x + toPt.x) / 2, Math.min(fromPt.y, toPt.y) - 52, toPt.x, toPt.y - 20);
      ctx.stroke();
      ctx.setLineDash([]);
      this.drawDiamondPath(ctx, toPt.x, toPt.y, 4);
      ctx.strokeStyle = fc.lethal ? '#facc15' : '#fb923c';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawCoverProp(ctx, tile, biome) {
    const c = this.tileToScreen(tile.x, tile.y, tile.height);
    const isFull = tile.cover === 'full';
    const propH = isFull ? 28 : 15;
    const hw = this.tileW * (isFull ? 0.34 : 0.27);
    const hh = this.tileH * (isFull ? 0.34 : 0.27);
    this.poly(ctx, [[c.x - hw, c.y], [c.x, c.y + hh], [c.x, c.y + hh - propH], [c.x - hw, c.y - propH]], biome.parapet);
    this.poly(ctx, [[c.x, c.y + hh], [c.x + hw, c.y], [c.x + hw, c.y - propH], [c.x, c.y + hh - propH]], biome.cliffRight);
    this.poly(ctx, [[c.x, c.y - hh - propH], [c.x + hw, c.y - propH], [c.x, c.y + hh - propH], [c.x - hw, c.y - propH]], biome.parapetTrim, biome.mortar, 1.4);
    ctx.fillStyle = isFull ? '#1e293b' : '#475569';
    ctx.font = '700 8.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isFull ? 'FULL' : 'HALF', c.x, c.y - propH + 3);
  }

  drawVfxAndCallouts(ctx, state, elapsed) {
    const fx = state.effects;
    if (!fx) return;

    for (const arc of fx.arcs) {
      const p1 = this.tileToScreen(arc.fromX, arc.fromY, state.tiles[arc.fromY]?.[arc.fromX]?.height ?? 0);
      const p2 = this.tileToScreen(arc.toX, arc.toY, state.tiles[arc.toY]?.[arc.toX]?.height ?? 0);
      const alpha = Math.max(0, 1 - arc.age / arc.ttl);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = arc.kind === 'lightning' ? 4.2 : 2.8;
      if (arc.kind === 'ricochet') ctx.setLineDash([5, 4]);
      if (arc.kind === 'lightning') {
        const mx = (p1.x + p2.x) / 2 + Math.sin(elapsed * 40) * 14;
        const my = (p1.y + p2.y) / 2 - 22 + Math.cos(elapsed * 33) * 10;
        ctx.lineWidth = 6.5;
        ctx.strokeStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y - 18);
        ctx.lineTo(mx, my);
        ctx.lineTo(p2.x, p2.y - 18);
        ctx.stroke();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#ecfeff';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y - 18);
        ctx.lineTo(mx, my);
        ctx.lineTo(p2.x, p2.y - 18);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y - 18);
        ctx.quadraticCurveTo((p1.x + p2.x) / 2, Math.min(p1.y, p2.y) - 48, p2.x, p2.y - 18);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of fx.particles) {
      const baseH = state.tiles[Math.round(p.y)]?.[Math.round(p.x)]?.height ?? 0;
      const pt = this.tileToScreen(p.x, p.y, baseH + p.z);
      const alpha = Math.max(0, 1 - p.age / p.ttl);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, p.size * (0.6 + alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pop of fx.popups) {
      const pt = this.tileToScreen(pop.x, pop.y, state.tiles[pop.y]?.[pop.x]?.height ?? 0);
      const lift = Math.min(20, pop.age * 16);
      const alpha = Math.min(1, (pop.ttl - pop.age) * 2.5);
      const isMiss = pop.kind === 'miss';
      const isCombo = pop.kind === 'combo' || pop.kind === 'lethal';
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = '800 13.5px system-ui, sans-serif';
      const boxW = ctx.measureText(pop.text).width + 22;
      const boxH = 26;
      const cx = Math.max(boxW / 2 + 16, Math.min(this.width - boxW / 2 - 16, pt.x + (pop.offsetX || 0)));
      const cy = Math.max(82, pt.y - 68 - (pop.stackOffset || 0) - lift + (pop.offsetY || 0));

      ctx.fillStyle = isMiss ? '#2a1215' : isCombo ? '#281709' : '#141a24';
      ctx.strokeStyle = isMiss ? '#fb7185' : isCombo ? '#fbbf24' : '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isMiss ? '#fecdd3' : isCombo ? '#fde047' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pop.text, cx, cy + 0.5);
      ctx.restore();
    }
  }
}
