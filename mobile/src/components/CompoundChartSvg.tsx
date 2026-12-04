import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import type { CompoundProjectionPoint } from '@ahorroapp/shared';

interface CompoundChartSvgProps {
  points: CompoundProjectionPoint[];
}

/**
 * Grafico de barras apiladas (Capital Aportado vs Interes Compuesto) en react-native-svg.
 */
export function CompoundChartSvg({ points }: CompoundChartSvgProps) {
  if (points.length === 0) {
    return null;
  }

  const maxBalance = Math.max(
    1,
    ...points.map((p) => Number.parseFloat(p.balance) || 0),
  );

  const width = 320;
  const height = 140;
  const barGap = 4;
  const barWidth = Math.max(6, (width - barGap * points.length) / points.length);

  return (
    <View className="gap-2">
      <View className="items-center">
        <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
          {points.map((point, idx) => {
            const contributed = Number.parseFloat(point.contributedTotal) || 0;
            const interest = Math.max(0, Number.parseFloat(point.interestTotal) || 0);
            const totalHeight = ((contributed + interest) / maxBalance) * (height - 12);
            const contributedHeight = (contributed / maxBalance) * (height - 12);
            const interestHeight = Math.max(0, totalHeight - contributedHeight);
            const x = idx * (barWidth + barGap);
            const yContributed = height - contributedHeight;
            const yInterest = yContributed - interestHeight;

            return (
              <Rect
                key={`c-${point.month}`}
                x={x}
                y={yContributed}
                width={barWidth}
                height={Math.max(1, contributedHeight)}
                rx={2}
                fill="#0f172a"
              />
            );
          })}
          {points.map((point, idx) => {
            const contributed = Number.parseFloat(point.contributedTotal) || 0;
            const interest = Math.max(0, Number.parseFloat(point.interestTotal) || 0);
            const totalHeight = ((contributed + interest) / maxBalance) * (height - 12);
            const contributedHeight = (contributed / maxBalance) * (height - 12);
            const interestHeight = Math.max(0, totalHeight - contributedHeight);
            const x = idx * (barWidth + barGap);
            const yInterest = height - contributedHeight - interestHeight;

            return interestHeight > 0.5 ? (
              <Rect
                key={`i-${point.month}`}
                x={x}
                y={yInterest}
                width={barWidth}
                height={interestHeight}
                rx={2}
                fill="#10b981"
              />
            ) : null;
          })}
        </Svg>
      </View>
      <View className="flex-row justify-center gap-5">
        <View className="flex-row items-center gap-1.5">
          <View className="w-3 h-3 rounded-sm bg-slate-900" />
          <Text className="text-xs text-slate-600">Capital aportado</Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <View className="w-3 h-3 rounded-sm bg-emerald-500" />
          <Text className="text-xs text-slate-600">Interes compuesto</Text>
        </View>
      </View>
    </View>
  );
}
