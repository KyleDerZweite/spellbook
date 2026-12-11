<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import FloatingStatus from '#lib/components/ui/FloatingStatus.svelte';
	import { savedProfile } from './profile.svelte.ts';
	const language = useLanguage();
</script>

{#if savedProfile.status !== 'live' && savedProfile.status !== 'idle'}<FloatingStatus>
		<p role="status">
			{language.t('sentence.Saved.changes.synchronization.is.p0', {
				p0: String(savedProfile.status)
			})}
		</p>
	</FloatingStatus>{/if}
