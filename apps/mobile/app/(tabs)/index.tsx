import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList } from 'react-native';
import {
	CatalogFilterChips,
	CatalogFilterOptions,
	defaultCatalogFilters,
	hasCatalogFilters,
	type CatalogFilters
} from '../../src/catalog-filters';
import { ListFilterOverlay, ListHeader } from '../../src/list-header';
import { useDebounced, useResource } from '../../src/resource';
import { useApp } from '../../src/session';
import {
	Copy,
	Field,
	Gate,
	Item,
	Loading,
	Pagination,
	Problem,
	Screen,
	listStyle
} from '../../src/ui';

const size = 40;

function CatalogSearch() {
	const { guestApi, t } = useApp();
	const router = useRouter();
	const { openFilters } = useLocalSearchParams<{ openFilters?: string }>();
	const [query, setQuery] = useState('');
	const [filters, setFilters] = useState(defaultCatalogFilters);
	const [filtersOpen, setFiltersOpen] = useState(false);
	const [offset, setOffset] = useState(0);
	const q = useDebounced(query.trim());
	const filtering = hasCatalogFilters(filters);
	const searching = Boolean(query.trim() || filtering);
	const settled = q === query.trim();
	const load = useCallback(
		(signal: AbortSignal) =>
			filtering
				? guestApi('post', '/api/v1/mtg/catalog/search', {
						body: { query: q, filters, offset, limit: size, facets: false },
						signal
					})
				: guestApi('get', '/api/v1/mtg/catalog/search', {
						query: { q, offset, limit: size },
						signal
					}),
		[filters, filtering, guestApi, offset, q]
	);
	const { state, refresh } = useResource(load, {
		enabled: searching && settled
	});

	useEffect(() => {
		if (openFilters) {
			setFiltersOpen(true);
			router.setParams({ openFilters: undefined });
		}
	}, [openFilters, router]);

	const change = (next: CatalogFilters) => {
		setFilters(next);
		setOffset(0);
		setFiltersOpen(false);
	};

	return (
		<>
			<ListHeader
				title={t('search')}
				filter={{
					label: t('filters'),
					expanded: filtersOpen,
					active: filtering,
					onPress: () => setFiltersOpen(true)
				}}
			/>
			<Field
				label={t('searchCards')}
				returnKeyType="search"
				value={query}
				onChangeText={(text) => {
					if (text.trim() !== query.trim()) setOffset(0);
					setQuery(text);
				}}
				maxLength={300}
			/>
			<CatalogFilterChips filters={filters} change={change} />
			{filtersOpen && (
				<ListFilterOverlay onClose={() => setFiltersOpen(false)}>
					<CatalogFilterOptions
						filters={filters}
						change={change}
						clear={() =>
							change({
								...defaultCatalogFilters,
								colorMatch: filters.colorMatch && {
									field: filters.colorMatch.field,
									any: [],
									all: []
								}
							})
						}
					/>
				</ListFilterOverlay>
			)}
			{!searching ? (
				<Copy kind="muted">{t('searchHelp')}</Copy>
			) : !settled || state.status === 'loading' ? (
				<Loading />
			) : state.status === 'error' ? (
				<Problem error={state.error} retry={refresh} />
			) : (
				<FlatList
					key={`${q}:${offset}`}
					data={state.data.hits}
					keyExtractor={(card) => card.id}
					keyboardShouldPersistTaps="handled"
					contentContainerStyle={listStyle}
					ListEmptyComponent={<Copy kind="muted">{t('noCards')}</Copy>}
					ListFooterComponent={
						<Pagination
							offset={offset}
							size={size}
							total={state.data.estimatedTotalHits}
							change={setOffset}
						/>
					}
					renderItem={({ item }) => (
						<Item
							title={item.printed_name || item.name}
							subtitle={[item.type_line, item.set_code?.toUpperCase()].filter(Boolean).join(' · ')}
							image={item.image_uri_small || item.image_uri}
							onPress={() =>
								router.push({
									pathname: '/printing/[id]',
									params: { id: item.id }
								})
							}
						/>
					)}
				/>
			)}
		</>
	);
}

export default function SearchScreen() {
	const { t, preferences } = useApp();
	return (
		<Screen inset>
			{preferences.origin ? (
				<CatalogSearch key={preferences.origin} />
			) : (
				<>
					<ListHeader title={t('search')} />
					<Gate />
				</>
			)}
		</Screen>
	);
}
