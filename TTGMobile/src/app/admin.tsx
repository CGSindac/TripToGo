import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Action } from '../components/AdminAction';
import { LocationEditor } from '../components/LocationEditor';
import { getDirectory } from '../data/admin';
import type { DirectoryUser } from '../data/admin';
import { formatAddress } from '../data/api';
import { useAccount } from '../data/auth';
import { getLocationPage } from '../data/places';
import type { LocationResponse } from '../data/places';

export default function Admin() {
  const router = useRouter();
  const account = useAccount();
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<'places' | 'accounts'>('places');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ places?: LocationResponse[]; accounts?: DirectoryUser[];
    totalPages: number; totalElements: number }>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editor, setEditor] = useState<{ place?: LocationResponse }>();

  useEffect(() => {
    if (!account?.admin || editor) return;
    const controller = new AbortController();
    setResult(undefined);
    setError('');
    const load = section === 'places'
      ? getLocationPage(query, page, controller.signal).then(({ content, page: metadata }) => ({ places: content, ...metadata }))
      : getDirectory(page, controller.signal).then(({ content, totalPages, totalElements }) =>
        ({ accounts: content, totalPages, totalElements }));
    load.then((data) => {
      if (controller.signal.aborted) return;
      if (page > 0 && page >= data.totalPages) setPage(Math.max(0, data.totalPages - 1));
      else setResult(data);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load records.');
    });
    return () => controller.abort();
  }, [account?.admin, editor, page, query, revision, section]);

  if (!account?.admin) return null;

  const switchSection = (next: typeof section) => {
    if (next === section) return;
    setResult(undefined);
    setNotice('');
    setPage(0);
    setSection(next);
  };

  return (
    <ScrollView key={editor ? 'editor' : 'directory'} keyboardShouldPersistTaps="handled" style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28 }]}>
      {editor ? <LocationEditor place={editor.place} onCancel={() => setEditor(undefined)} onDone={(message) => {
        setNotice(message);
        setEditor(undefined);
      }} /> : <>
        <Action label="My account" onPress={() => router.dismissTo('/profile')} />
        <View style={styles.hero}>
          <Text accessibilityRole="header" style={styles.title}>Admin workspace</Text>
          <Text style={styles.heroText}>Manage the Lipa City catalog and review community submissions.</Text>
          <Action label="Open moderation queue" onPress={() => router.push('/moderation')} />
        </View>
        <View style={styles.row}>
          <Action label="Places" selected={section === 'places'} onPress={() => switchSection('places')} />
          <Action label="Accounts" selected={section === 'accounts'} onPress={() => switchSection('accounts')} />
        </View>
        {section === 'places' && <View style={styles.row}>
          <TextInput accessibilityLabel="Search places" placeholder="Search by name or address" placeholderTextColor="#665E80"
            value={search} onChangeText={setSearch} maxLength={255} style={styles.search} returnKeyType="search"
            onSubmitEditing={() => { setPage(0); setQuery(search.trim()); }} />
          <Action label="Search" onPress={() => { setPage(0); setQuery(search.trim()); }} />
          <Action label="Add place" selected onPress={() => { setNotice(''); setEditor({}); }} />
        </View>}
        {!!notice && <Text accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
        {error ? <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.body}>{error}</Text>
          <Action label="Try again" onPress={() => setRevision((value) => value + 1)} />
        </View> : !result ? <ActivityIndicator accessibilityLabel="Loading records" color="#593BFA" /> : <>
          <Text style={styles.body}>{result.totalElements} {section === 'places' ? 'places' : 'accounts'}</Text>
          {result.totalElements === 0 && <Text style={styles.body}>{section === 'places' ? 'No matching places.' : 'No accounts found.'}</Text>}
          {result.places?.map((place) => <View key={place.locationId} style={styles.card}>
            <Text style={styles.name}>{place.name}</Text>
            <Text style={styles.body}>{formatAddress(place.address)}</Text>
            {place.tags.length > 0 && <Text style={styles.body}>{place.tags.map((tag) => tag.name).join(' · ')}</Text>}
            <Action label="Edit place" accessibilityLabel={`Edit ${place.name}`} onPress={() => { setNotice(''); setEditor({ place }); }} />
          </View>)}
          {result.accounts?.map((user) => <View key={user.userId} style={styles.card}>
            <Text style={styles.name}>{user.username}</Text>
            <Text style={styles.body}>{user.email}</Text>
            <Text style={styles.body}>{user.active ? 'Active' : 'Deactivated'}</Text>
          </View>)}
          {result.totalPages > 1 && <View style={styles.row}>
            {page > 0 && <Action label="Previous" onPress={() => { setResult(undefined); setPage(page - 1); }} />}
            <Text style={styles.body}>Page {page + 1} of {result.totalPages}</Text>
            {page + 1 < result.totalPages && <Action label="Next" onPress={() => { setResult(undefined); setPage(page + 1); }} />}
          </View>}
        </>}
      </>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F4FC' },
  content: { width: '100%', maxWidth: 800, alignSelf: 'center', paddingHorizontal: 20, gap: 14 },
  hero: { backgroundColor: '#20163E', borderRadius: 22, padding: 22, gap: 12, alignItems: 'flex-start' },
  title: { color: '#FFF', fontSize: 32, fontWeight: '900' },
  heroText: { color: '#E5DDFB', fontSize: 16, lineHeight: 23 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  search: { flexGrow: 1, minWidth: 180, minHeight: 44, paddingHorizontal: 12, color: '#21183D',
    backgroundColor: '#FFF', borderColor: '#D8D0E9', borderWidth: 1, borderRadius: 10, fontSize: 16 },
  card: { borderColor: '#D8D0E9', backgroundColor: '#FFF', borderWidth: 1, borderRadius: 14, padding: 14, gap: 6 },
  name: { color: '#21183D', fontSize: 18, fontWeight: '800' },
  body: { color: '#504568', fontSize: 16, lineHeight: 22 },
});


