import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../context/AuthContext';

export function WorkspaceBar({ title }: { title: string }) {
  const { workspaces, activeWorkspace, selectWorkspace } = useAuth();

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-2xl font-bold text-slate-900 flex-1">{title}</Text>
        {activeWorkspace ? (
          <View className="rounded-full bg-slate-200 px-3 py-1">
            <Text className="text-[11px] font-semibold text-slate-700">
              {activeWorkspace.type === 'SHARED' ? 'Pareja' : 'Personal'} · {activeWorkspace.baseCurrency} · FX{' '}
              {activeWorkspace.canonicalFxRateType ?? 'MEP'}
            </Text>
          </View>
        ) : null}
      </View>

      {workspaces.length > 1 ? (
        <View className="flex-row flex-wrap gap-2">
          {workspaces.map((ws) => {
            const active = ws.id === activeWorkspace?.id;
            return (
              <Pressable
                key={ws.id}
                onPress={() => selectWorkspace(ws.id)}
                className={`rounded-full px-3.5 py-1.5 border ${
                  active ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-300'
                }`}
              >
                <Text className={`text-xs font-semibold ${active ? 'text-white' : 'text-slate-700'}`}>
                  {ws.name} ({ws.type === 'SHARED' ? 'Pareja' : 'Personal'})
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
