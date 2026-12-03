import { Tabs } from 'expo-router';
import { Layers3, Library, Search, Settings2, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useApp } from '../../src/session';

function TabIcon({
	icon: Icon,
	focused,
	color,
	size
}: {
	icon: LucideIcon;
	focused: boolean;
	color: ColorValue | null;
	size: number;
}) {
	const { colors } = useApp();
	return (
		<View style={[styles.icon, focused && { backgroundColor: colors.selection }]}>
			<Icon
				color={color ?? colors.muted}
				size={Math.min(size, 22)}
				strokeWidth={focused ? 2.4 : 2}
			/>
		</View>
	);
}

export default function TabsLayout() {
	const { t, colors } = useApp();
	return (
		<Tabs
			screenOptions={{
				headerShown: false,
				tabBarActiveTintColor: colors.text,
				tabBarInactiveTintColor: colors.muted,
				tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
				tabBarLabelStyle: { fontWeight: '600' },
				tabBarIconStyle: { width: 52, height: 28 }
			}}
		>
			<Tabs.Screen
				name="index"
				options={{
					title: t('search'),
					tabBarIcon: (props) => <TabIcon icon={Search} {...props} />
				}}
			/>
			<Tabs.Screen
				name="inventory"
				options={{
					title: t('inventory'),
					tabBarIcon: (props) => <TabIcon icon={Library} {...props} />
				}}
			/>
			<Tabs.Screen
				name="decks"
				options={{
					title: t('decks'),
					tabBarIcon: (props) => <TabIcon icon={Layers3} {...props} />
				}}
			/>
			<Tabs.Screen
				name="more"
				options={{
					title: t('more'),
					tabBarIcon: (props) => <TabIcon icon={Settings2} {...props} />
				}}
			/>
		</Tabs>
	);
}

const styles = StyleSheet.create({
	icon: { width: 52, height: 28, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }
});
