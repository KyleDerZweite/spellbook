import { Funnel, Search, X } from 'lucide-react-native';
import type { PropsWithChildren } from 'react';
import {
	Keyboard,
	KeyboardAvoidingView,
	Modal,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
	useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from './session';
import { Copy } from './ui';

type Action = {
	label: string;
	onPress: () => void;
	expanded?: boolean;
	active?: boolean;
};

export function ListHeader({
	title,
	search,
	filter,
	children
}: PropsWithChildren<{ title: string; search?: Action; filter?: Action }>) {
	const { colors } = useApp();
	return (
		<View style={styles.header}>
			<View style={styles.title}>
				<Copy kind="title">{title}</Copy>
			</View>
			{children}
			{[
				{ action: search, Icon: Search },
				{ action: filter, Icon: Funnel }
			].map(
				({ action, Icon }, index) =>
					action && (
						<Pressable
							key={index}
							accessibilityRole="button"
							accessibilityLabel={action.label}
							accessibilityState={{
								expanded: action.expanded,
								selected: action.active
							}}
							onPress={() => {
								if (Icon === Funnel) Keyboard.dismiss();
								action.onPress();
							}}
							style={({ pressed }) => [
								styles.action,
								{
									backgroundColor:
										pressed || action.expanded || (action.active && Icon === Search)
											? colors.selection
											: 'transparent'
								}
							]}
						>
							<Icon
								size={23}
								color={colors.text}
								fill={action.active && Icon === Funnel ? colors.text : 'none'}
							/>
						</Pressable>
					)
			)}
		</View>
	);
}

export function ListFilterOverlay({
	onClose,
	children
}: PropsWithChildren<{ onClose: () => void }>) {
	const { colors, t } = useApp();
	const close = () => {
		Keyboard.dismiss();
		onClose();
	};
	return (
		<Modal transparent onRequestClose={close}>
			<SafeAreaView style={styles.overlay}>
				<Pressable
					accessible={false}
					importantForAccessibility="no"
					onPress={close}
					style={StyleSheet.absoluteFill}
				/>
				<KeyboardAvoidingView
					pointerEvents="box-none"
					behavior={Platform.OS === 'ios' ? 'padding' : undefined}
					style={styles.overlayContent}
				>
					<View
						accessibilityViewIsModal
						onAccessibilityEscape={close}
						style={[styles.dialog, { backgroundColor: colors.surface, borderColor: colors.border }]}
					>
						<View style={styles.dialogHeader}>
							<Copy kind="heading">{t('filters')}</Copy>
							<Pressable
								accessibilityRole="button"
								accessibilityLabel={t('closeFilters')}
								onPress={close}
								style={styles.action}
							>
								<X size={21} color={colors.text} />
							</Pressable>
						</View>
						<ScrollView
							keyboardShouldPersistTaps="handled"
							contentContainerStyle={styles.filterContent}
							style={styles.filterScroll}
						>
							{children}
						</ScrollView>
					</View>
				</KeyboardAvoidingView>
			</SafeAreaView>
		</Modal>
	);
}

export type FilterChip = { key: string; label: string; remove: () => void };

export function AppliedFilters({ chips }: { chips: FilterChip[] }) {
	const { colors, t } = useApp();
	const { width } = useWindowDimensions();
	if (!chips.length) return null;
	return (
		<ScrollView
			horizontal
			keyboardShouldPersistTaps="handled"
			showsHorizontalScrollIndicator={false}
			style={styles.chipStrip}
			contentContainerStyle={styles.chipContent}
		>
			{chips.map(({ key, label, remove }) => (
				<Pressable
					key={key}
					accessibilityRole="button"
					accessibilityLabel={t('removeFilter').replace('{filter}', () => label)}
					onPress={remove}
					style={({ pressed }) => [
						styles.chip,
						{
							maxWidth: width - 48,
							backgroundColor: pressed ? colors.selection : colors.elevated
						}
					]}
				>
					<Text style={[styles.chipLabel, { color: colors.text }]}>{label}</Text>
					<X size={14} color={colors.muted} />
				</Pressable>
			))}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	header: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
	title: { flex: 1 },
	action: {
		alignItems: 'center',
		justifyContent: 'center',
		width: 44,
		height: 44,
		borderRadius: 22
	},
	overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.32)' },
	overlayContent: {
		flex: 1,
		alignItems: 'center',
		paddingHorizontal: 16,
		paddingTop: 56,
		paddingBottom: 12
	},
	dialog: {
		width: '100%',
		maxWidth: 520,
		flexShrink: 1,
		borderWidth: StyleSheet.hairlineWidth,
		borderRadius: 18
	},
	dialogHeader: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		paddingLeft: 12,
		paddingRight: 4
	},
	filterScroll: { flexGrow: 0 },
	filterContent: { paddingHorizontal: 12, paddingBottom: 12, gap: 10 },
	chipStrip: { flexGrow: 0 },
	chipContent: { gap: 7 },
	chip: {
		minHeight: 34,
		borderRadius: 18,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingHorizontal: 10,
		paddingVertical: 5
	},
	chipLabel: { flexShrink: 1, fontSize: 13, fontWeight: '600' }
});
