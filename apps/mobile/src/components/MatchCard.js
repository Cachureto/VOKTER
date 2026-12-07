import { memo } from 'react';
import { Image, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { resolveImage } from '../lib/api';
import { formatKickoff } from '../lib/format';
import { nombreCorto, siglas } from '../lib/teams';
import { DORADO } from '../theme/colors';
import { makeStyles, useTheme } from '../theme';
import { LiveDot } from './Motion';
import OddButton from './OddButton';
import Tap from './Tap';

/**
 * Escudo del equipo. API-Football trae el escudo oficial; si falta, se
 * muestran las siglas sobre una placa neutra (sin colores del equipo).
 */
export function Escudo({ team, size = 40, plate = true }) {
  const styles = useStyles();
  const uri = resolveImage(team.logoUrl);
  const radio = Math.round(size * 0.32);
  if (uri) {
    return (
      <View
        style={[
          plate ? styles.badge : styles.badgeBare,
          { width: size, height: size, borderRadius: plate ? radio : 0 },
        ]}
      >
        <Image
          source={{ uri }}
          style={{ width: size * (plate ? 0.74 : 1), height: size * (plate ? 0.74 : 1) }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </View>
    );
  }
  const texto = siglas(team);
  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: radio }]}>
      <Text style={[styles.badgeText, { fontSize: size * (texto.length > 3 ? 0.24 : 0.3) }]}>{texto}</Text>
    </View>
  );
}

function estadoTexto(match) {
  if (match.status === 'cancelled') return 'Cancelado';
  if (match.status === 'finished') return 'Final';
  return formatKickoff(match.kickoffAt);
}

function Cuotas({ match, styles }) {
  const mk = match.market;
  const terminado = match.status === 'finished' || match.status === 'cancelled';
  if (mk?.selections?.length) {
    return (
      <View style={styles.odds}>
        {mk.selections.slice(0, 3).map((s) => (
          <OddButton key={s.id} match={match} market={mk} selection={s} />
        ))}
      </View>
    );
  }
  return terminado ? null : <Text style={styles.noOdds}>Cuotas no disponibles para este mercado</Text>;
}

/**
 * Tarjeta grande del carrusel: los dos escudos enfrentados sobre el fondo de
 * la marca, con la hora (o el marcador) al centro; abajo la liga y las cuotas.
 */
export const MatchHeroCard = memo(function MatchHeroCard({ match, width = 290 }) {
  const styles = useStyles();
  const router = useRouter();
  const enVivo = match.status === 'live';

  const lado = (team) => (
    <View style={styles.heroSide}>
      <Escudo team={team} size={54} />
      <Text style={styles.heroName} numberOfLines={1}>
        {nombreCorto(team)}
      </Text>
    </View>
  );

  return (
    <Tap
      onPress={() => router.push(`/partido/${match.id}`)}
      scaleTo={0.97}
      style={[styles.hero, { width }]}
      accessibilityRole="button"
      accessibilityLabel={`${match.home.name} contra ${match.away.name}`}
    >
      <View style={styles.stage}>
        {/* Brillo dorado de la marca y una franja diagonal, sin colores de equipos. */}
        <View style={styles.stageGlow} />
        <View style={styles.stageRow}>
          {lado(match.home)}
          <View style={styles.stageCenter}>
            {enVivo ? (
              <View style={styles.livePill}>
                <LiveDot size={6} color="#ffffff" />
                <Text style={styles.livePillText}>{match.minute ? `${match.minute}'` : 'VIVO'}</Text>
              </View>
            ) : (
              <Text style={styles.stageTime} numberOfLines={1}>
                {estadoTexto(match)}
              </Text>
            )}
            <Text style={styles.stageVs}>
              {match.score ? `${match.score.home} - ${match.score.away}` : 'VS'}
            </Text>
          </View>
          {lado(match.away)}
        </View>
      </View>
      <View style={styles.heroBody}>
        <View style={styles.heroMeta}>
          <Text style={styles.metaText} numberOfLines={1}>
            {match.league.name}
            {match.round ? ` · ${match.round}` : ''}
          </Text>
          {match.marketsCount > 1 && <Text style={styles.metaText}>+{match.marketsCount - 1}</Text>}
        </View>
        <Cuotas match={match} styles={styles} />
      </View>
    </Tap>
  );
});

/**
 * Tarjeta de partido para listas: liga y hora arriba, los equipos en filas
 * con sus insignias y el marcador, y las cuotas abajo.
 */
function MatchCard({ match }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const enVivo = match.status === 'live';
  const terminado = match.status === 'finished' || match.status === 'cancelled';
  const gana = (lado) =>
    terminado &&
    match.score &&
    (lado === 'home' ? match.score.home > match.score.away : match.score.away > match.score.home);

  const fila = (lado) => (
    <View style={styles.teamRow}>
      <Escudo team={match[lado]} size={30} />
      <Text style={[styles.teamName, gana(lado) && styles.winner]} numberOfLines={1}>
        {match[lado].name}
      </Text>
      {match.score && (
        <Text style={[styles.goals, (enVivo || gana(lado)) && styles.goalsOn]}>{match.score[lado]}</Text>
      )}
    </View>
  );

  return (
    <Tap
      onPress={() => router.push(`/partido/${match.id}`)}
      scaleTo={0.98}
      style={[styles.card, enVivo && styles.cardLive]}
      accessibilityRole="button"
      accessibilityLabel={`${match.home.name} contra ${match.away.name}`}
    >
      <View style={styles.top}>
        <Text style={styles.metaText} numberOfLines={1}>
          {match.league.name}
        </Text>
        {enVivo ? (
          <View style={styles.live}>
            <LiveDot size={6} />
            <Text style={styles.liveText}>{match.minute ? `${match.minute}'` : 'EN VIVO'}</Text>
          </View>
        ) : (
          <Text style={styles.time}>{estadoTexto(match)}</Text>
        )}
      </View>
      <View style={styles.teams}>
        {fila('home')}
        {fila('away')}
      </View>
      <Cuotas match={match} styles={styles} />
      {match.marketsCount > 1 && !terminado && (
        <View style={styles.more}>
          <Text style={styles.moreText}>+{match.marketsCount - 1} mercados</Text>
          <Ionicons name="chevron-forward" size={13} color={colors.accent} />
        </View>
      )}
    </Tap>
  );
}

export default memo(MatchCard);

const useStyles = makeStyles((colors) => ({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
  },
  badgeBare: { alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.foreground, fontWeight: '900', letterSpacing: 0.2 },
  // ---- tarjeta grande ----
  hero: {
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stage: { height: 132, overflow: 'hidden', backgroundColor: colors.surface2, justifyContent: 'center' },
  stageGlow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    top: -120,
    alignSelf: 'center',
    backgroundColor: DORADO.fondo,
    opacity: 0.14,
  },
  stageStripe: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 26,
    backgroundColor: DORADO.fondo,
    opacity: 0.08,
    transform: [{ skewX: '-18deg' }],
  },
  stageRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  heroSide: { flex: 1, alignItems: 'center', gap: 8 },
  heroName: { maxWidth: '100%', color: colors.foreground, fontSize: 13, fontWeight: '800', letterSpacing: 0.2 },
  stageCenter: { width: 78, alignItems: 'center', gap: 4 },
  stageTime: { color: colors.muted, fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase' },
  stageVs: { color: colors.accent, fontSize: 22, fontWeight: '900', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.danger,
  },
  livePillText: { color: '#ffffff', fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
  heroBody: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14 },
  heroMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  // ---- tarjeta de lista ----
  card: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardLive: { borderColor: colors.dangerLine },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  metaText: { flexShrink: 1, color: colors.muted, fontSize: 12.5, fontWeight: '600' },
  time: { color: colors.foreground, fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.danger,
  },
  liveText: { color: '#ffffff', fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  teams: { gap: 8, marginTop: 12, marginBottom: 14 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  teamName: { flex: 1, color: colors.foreground, fontSize: 15, fontWeight: '600' },
  goals: {
    color: colors.muted,
    fontSize: 20,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    minWidth: 20,
    textAlign: 'right',
  },
  goalsOn: { color: colors.foreground },
  winner: { color: colors.foreground, fontWeight: '800' },
  odds: { flexDirection: 'row', gap: 8 },
  noOdds: { color: colors.subtle, fontSize: 12.5, paddingVertical: 4 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2, marginTop: 10 },
  moreText: { color: colors.accent, fontSize: 12.5, fontWeight: '700' },
}));
