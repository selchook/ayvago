import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { CHARACTER_IDS, generateGuestName, RETIRED_CHARACTER_IDS } from '@ayvago/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ayvago',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const guest = (uid: string) =>
  env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const google = (uid: string, claims: Record<string, unknown> = {}) =>
  env
    .authenticatedContext(uid, { firebase: { sign_in_provider: 'google.com' }, ...claims })
    .firestore();

function newProfile(overrides: Record<string, unknown> = {}) {
  return {
    username: 'PixelFox4821',
    isGuest: true,
    locale: 'en',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

// Seeds a profile bypassing the rules, as if created earlier.
async function seed(uid: string, data: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', uid), {
      username: 'PixelFox4821',
      isGuest: true,
      locale: 'en',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      ...data,
    });
  });
}

describe('users/{uid} create', () => {
  it('lets a guest create their own profile', async () => {
    await assertSucceeds(setDoc(doc(guest('alice'), 'users', 'alice'), newProfile()));
  });

  it('accepts generated Turkish guest names', async () => {
    const username = generateGuestName('tr', () => 0.4);
    await assertSucceeds(
      setDoc(doc(guest('alice'), 'users', 'alice'), newProfile({ username, locale: 'tr' })),
    );
  });

  it('lets a Google user create a registered profile', async () => {
    await assertSucceeds(
      setDoc(doc(google('bob'), 'users', 'bob'), newProfile({ isGuest: false })),
    );
  });

  it('treats a Facebook user like a Google user (slice 5.33)', async () => {
    const facebook = (uid: string) =>
      env.authenticatedContext(uid, { firebase: { sign_in_provider: 'facebook.com' } }).firestore();
    await assertFails(setDoc(doc(facebook('cem'), 'users', 'cem'), newProfile({ isGuest: true })));
    await assertSucceeds(
      setDoc(doc(facebook('cem'), 'users', 'cem'), newProfile({ isGuest: false })),
    );
    // a guest upgraded with Facebook marks the profile registered, and cannot go back
    await seed('dan');
    await assertSucceeds(
      updateDoc(doc(facebook('dan'), 'users', 'dan'), {
        isGuest: false,
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(facebook('dan'), 'users', 'dan'), {
        isGuest: true,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("rejects writing someone else's profile", async () => {
    await assertFails(setDoc(doc(guest('mallory'), 'users', 'alice'), newProfile()));
  });

  it('rejects signed-out writes', async () => {
    await assertFails(
      setDoc(doc(env.unauthenticatedContext().firestore(), 'users', 'alice'), newProfile()),
    );
  });

  it('rejects a guest claiming to be registered and vice versa', async () => {
    await assertFails(
      setDoc(doc(guest('alice'), 'users', 'alice'), newProfile({ isGuest: false })),
    );
    await assertFails(setDoc(doc(google('bob'), 'users', 'bob'), newProfile({ isGuest: true })));
  });

  it('rejects fields the client may not set', async () => {
    for (const extra of [{ level: 99 }, { xp: 1e9 }, { country: 'TR' }, { banned: false }]) {
      await assertFails(setDoc(doc(guest('alice'), 'users', 'alice'), newProfile(extra)));
    }
  });

  it('rejects missing fields', async () => {
    const { locale: _locale, ...withoutLocale } = newProfile();
    await assertFails(setDoc(doc(guest('alice'), 'users', 'alice'), withoutLocale));
  });

  it('rejects invalid usernames and locales', async () => {
    for (const username of ['ab', '1abc', 'a'.repeat(21), '<script>', 'has space', 42]) {
      await assertFails(setDoc(doc(guest('alice'), 'users', 'alice'), newProfile({ username })));
    }
    await assertFails(setDoc(doc(guest('alice'), 'users', 'alice'), newProfile({ locale: 'de' })));
  });

  it('rejects client-chosen timestamps', async () => {
    const past = Timestamp.fromDate(new Date('2020-01-01'));
    await assertFails(
      setDoc(doc(guest('alice'), 'users', 'alice'), newProfile({ createdAt: past })),
    );
  });

  it('rejects banned players', async () => {
    await assertFails(
      setDoc(doc(google('bob', { banned: true }), 'users', 'bob'), newProfile({ isGuest: false })),
    );
  });
});

describe('users/{uid} read', () => {
  it('lets the owner read their profile and nobody else', async () => {
    await seed('alice');
    await assertSucceeds(getDoc(doc(guest('alice'), 'users', 'alice')));
    await assertFails(getDoc(doc(guest('mallory'), 'users', 'alice')));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users', 'alice')));
  });
});

describe('users/{uid} update', () => {
  it('marks the profile registered after the guest links Google (same uid)', async () => {
    await seed('alice');
    await assertSucceeds(
      updateDoc(doc(google('alice'), 'users', 'alice'), {
        isGuest: false,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('keeps isGuest consistent with the sign-in provider', async () => {
    await seed('alice');
    await assertFails(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        isGuest: false,
        updatedAt: serverTimestamp(),
      }),
    );
    await seed('bob', { isGuest: false });
    await assertFails(
      updateDoc(doc(google('bob'), 'users', 'bob'), {
        isGuest: true,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('lets the owner change their locale', async () => {
    await seed('alice');
    await assertSucceeds(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        locale: 'tr',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('lets the owner save avatar, theme and mode preferences', async () => {
    await seed('alice');
    await assertSucceeds(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        avatarId: 'rocket-violet',
        theme: 'arcade',
        mode: 'dark',
        updatedAt: serverTimestamp(),
      }),
    );
    // Every theme in packages/themes THEME_IDS is accepted, including the Ayvago Arcade theme.
    for (const theme of ['minimal', 'cartoon', 'arcade']) {
      await assertSucceeds(
        updateDoc(doc(guest('alice'), 'users', 'alice'), { theme, updatedAt: serverTimestamp() }),
      );
    }
  });

  it('rejects unknown preference values', async () => {
    await seed('alice');
    for (const change of [
      { avatarId: 'https://evil.example/a.png' },
      { avatarId: 'Rocket-Violet' },
      { avatarId: 42 },
      { theme: 'neon' },
      { mode: 'auto' },
    ]) {
      await assertFails(
        updateDoc(doc(guest('alice'), 'users', 'alice'), {
          ...change,
          updatedAt: serverTimestamp(),
        }),
      );
    }
  });

  it('lets guests and registered players choose any of the five characters', async () => {
    await seed('alice');
    for (const characterId of CHARACTER_IDS) {
      await assertSucceeds(
        updateDoc(doc(guest('alice'), 'users', 'alice'), {
          characterId,
          updatedAt: serverTimestamp(),
        }),
      );
    }
    await seed('bob', { isGuest: false });
    await assertSucceeds(
      updateDoc(doc(google('bob'), 'users', 'bob'), {
        characterId: 'zombie',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  // Slice 5.18: "do not disturb" for table invites (docs/adr/0019).
  it('lets the owner switch table invites off and on, as a boolean only', async () => {
    await seed('alice');
    for (const invitesOff of [true, false]) {
      await assertSucceeds(
        updateDoc(doc(guest('alice'), 'users', 'alice'), {
          invitesOff,
          updatedAt: serverTimestamp(),
        }),
      );
    }
    await assertFails(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        invitesOff: 'yes',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(guest('bob'), 'users', 'alice'), {
        invitesOff: true,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('lets the owner remove their character choice', async () => {
    await seed('alice', { characterId: 'rookie' });
    await assertSucceeds(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        characterId: deleteField(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  // Slice 5.1b retired the five alien characters; some profiles still hold one.
  it('lets a profile holding a retired alien character pick a listed one or clear it', async () => {
    await seed('alice', { characterId: 'alien-green' });
    await assertSucceeds(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        characterId: 'explorer',
        updatedAt: serverTimestamp(),
      }),
    );
    const stored = await getDoc(doc(guest('alice'), 'users', 'alice'));
    expect(stored.get('characterId')).toBe('explorer');

    await seed('bob', { isGuest: false, characterId: 'alien-pink' });
    await assertSucceeds(
      updateDoc(doc(google('bob'), 'users', 'bob'), {
        characterId: deleteField(),
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('keeps other profile updates working while a retired character is stored', async () => {
    await seed('alice', { characterId: 'alien-blue' });
    await assertSucceeds(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        locale: 'tr',
        theme: 'arcade',
        updatedAt: serverTimestamp(),
      }),
    );
    // Linking Google marks the profile registered (the sign-in transaction in store.ts).
    await assertSucceeds(
      updateDoc(doc(google('alice'), 'users', 'alice'), {
        isGuest: false,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('keeps other profile updates working while the retired retro theme is stored', async () => {
    await seed('alice', { theme: 'retro' });
    await assertSucceeds(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        locale: 'tr',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        theme: 'arcade',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('never accepts the retired retro theme as a new choice', async () => {
    await seed('alice', { theme: 'minimal' });
    await assertFails(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        theme: 'retro',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('never accepts a retired alien character as a new choice', async () => {
    await seed('alice');
    await seed('bob', { characterId: 'alien-green' });
    for (const characterId of RETIRED_CHARACTER_IDS) {
      await assertFails(
        updateDoc(doc(guest('alice'), 'users', 'alice'), {
          characterId,
          updatedAt: serverTimestamp(),
        }),
      );
      if (characterId === 'alien-green') continue;
      // Nor a switch from one retired id to another.
      await assertFails(
        updateDoc(doc(guest('bob'), 'users', 'bob'), {
          characterId,
          updatedAt: serverTimestamp(),
        }),
      );
    }
  });

  it('rejects unknown characters, other players and banned players', async () => {
    await seed('alice');
    for (const characterId of [
      'alien-red',
      'Adventurer',
      'zombie_1',
      '',
      null,
      42,
      ['zombie'],
      '/characters/zombie.png',
    ]) {
      await assertFails(
        updateDoc(doc(guest('alice'), 'users', 'alice'), {
          characterId,
          updatedAt: serverTimestamp(),
        }),
      );
    }
    await assertFails(
      updateDoc(doc(guest('mallory'), 'users', 'alice'), {
        characterId: 'zombie',
        updatedAt: serverTimestamp(),
      }),
    );
    await seed('bob', { isGuest: false });
    await assertFails(
      updateDoc(doc(google('bob', { banned: true }), 'users', 'bob'), {
        characterId: 'zombie',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('does not accept a character on profile creation (it is a later choice)', async () => {
    await assertFails(
      setDoc(doc(guest('alice'), 'users', 'alice'), newProfile({ characterId: 'zombie' })),
    );
  });

  it('does not allow changing the username yet', async () => {
    await seed('alice');
    await assertFails(
      updateDoc(doc(guest('alice'), 'users', 'alice'), {
        username: 'Admin',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('requires a server timestamp and rejects other users', async () => {
    await seed('alice');
    await assertFails(updateDoc(doc(guest('alice'), 'users', 'alice'), { locale: 'tr' }));
    await assertFails(
      updateDoc(doc(guest('mallory'), 'users', 'alice'), {
        locale: 'tr',
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe('users/{uid} delete', () => {
  it('lets players delete their own profile and nobody else', async () => {
    await seed('alice');
    await assertFails(deleteDoc(doc(guest('mallory'), 'users', 'alice')));
    await assertFails(deleteDoc(doc(env.unauthenticatedContext().firestore(), 'users', 'alice')));
    await assertSucceeds(deleteDoc(doc(guest('alice'), 'users', 'alice')));
  });
});

describe('users/{uid}/library/state', () => {
  const library = (overrides: Record<string, unknown> = {}) => ({
    favorites: ['orb-surge'],
    recent: [{ slug: 'orb-surge', playedAt: 1700000000000 }],
    best: { 'orb-surge': { score: 420, order: 'desc' } },
    updatedAt: serverTimestamp(),
    ...overrides,
  });
  const ref = (db: ReturnType<typeof guest>, uid: string) =>
    doc(db, 'users', uid, 'library', 'state');

  it('lets the owner write and read their library, guests included', async () => {
    await assertSucceeds(setDoc(ref(guest('alice'), 'alice'), library()));
    await assertSucceeds(getDoc(ref(guest('alice'), 'alice')));
    await assertSucceeds(setDoc(ref(google('bob'), 'bob'), library({ favorites: [] })));
  });

  it("keeps other players out of someone's library", async () => {
    await assertFails(setDoc(ref(guest('mallory'), 'alice'), library()));
    await assertSucceeds(setDoc(ref(guest('alice'), 'alice'), library()));
    await assertFails(getDoc(ref(guest('mallory'), 'alice')));
    await assertFails(getDoc(ref(env.unauthenticatedContext().firestore(), 'alice')));
  });

  it('rejects unknown fields, wrong types and client timestamps', async () => {
    await assertFails(setDoc(ref(guest('alice'), 'alice'), library({ coins: 1e6 })));
    await assertFails(setDoc(ref(guest('alice'), 'alice'), library({ favorites: 'orb-surge' })));
    await assertFails(setDoc(ref(guest('alice'), 'alice'), library({ best: ['x'] })));
    await assertFails(
      setDoc(
        ref(guest('alice'), 'alice'),
        library({ updatedAt: Timestamp.fromDate(new Date('2020-01-01')) }),
      ),
    );
    const { recent: _recent, ...withoutRecent } = library();
    await assertFails(setDoc(ref(guest('alice'), 'alice'), withoutRecent));
  });

  it('enforces the size limits', async () => {
    const slugs = (n: number) => Array.from({ length: n }, (_, i) => `game-${i}`);
    await assertSucceeds(setDoc(ref(guest('alice'), 'alice'), library({ favorites: slugs(200) })));
    await assertFails(setDoc(ref(guest('alice'), 'alice'), library({ favorites: slugs(201) })));
    const plays = (n: number) => slugs(n).map((slug, i) => ({ slug, playedAt: i }));
    await assertFails(setDoc(ref(guest('alice'), 'alice'), library({ recent: plays(21) })));
    const bests = Object.fromEntries(slugs(301).map((slug) => [slug, { score: 1, order: 'desc' }]));
    await assertFails(setDoc(ref(guest('alice'), 'alice'), library({ best: bests })));
  });

  it('can be deleted by its owner only, and not written by banned players', async () => {
    await assertSucceeds(setDoc(ref(guest('alice'), 'alice'), library()));
    await assertFails(deleteDoc(ref(guest('mallory'), 'alice')));
    await assertSucceeds(deleteDoc(ref(guest('alice'), 'alice')));
    await assertFails(setDoc(ref(google('bob', { banned: true }), 'bob'), library()));
  });
});

describe('users/{uid}/progress/summary', () => {
  const ref = (db: ReturnType<typeof guest>, uid: string) =>
    doc(db, 'users', uid, 'progress', 'summary');

  beforeEach(async () => {
    await seed('alice', { xp: 350, level: 3 });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/alice/progress/summary'), {
        xp: 350,
        level: 3,
        runs: 12,
      });
    });
  });

  it('can be read by its owner, guests included, and by admins', async () => {
    await assertSucceeds(getDoc(ref(guest('alice'), 'alice')));
    await assertSucceeds(getDoc(ref(google('boss', { admin: true }), 'alice')));
  });

  it('cannot be read by other players or signed-out visitors', async () => {
    await assertFails(getDoc(ref(guest('mallory'), 'alice')));
    await assertFails(getDoc(ref(env.unauthenticatedContext().firestore(), 'alice')));
  });

  it('cannot be written by anyone, its owner and admins included', async () => {
    await assertFails(setDoc(ref(guest('alice'), 'alice'), { xp: 1e9, level: 99 }));
    await assertFails(updateDoc(ref(guest('alice'), 'alice'), { xp: 1e9 }));
    await assertFails(deleteDoc(ref(guest('alice'), 'alice')));
    await assertFails(setDoc(ref(guest('bob'), 'bob'), { xp: 10 }));
    await assertFails(updateDoc(ref(google('boss', { admin: true }), 'alice'), { xp: 0 }));
  });

  it("keeps xp and level on the profile out of the owner's reach", async () => {
    const db = guest('alice');
    await assertFails(
      updateDoc(doc(db, 'users', 'alice'), { xp: 1e9, updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(doc(db, 'users', 'alice'), { level: 99, updatedAt: serverTimestamp() }),
    );
    await assertFails(
      updateDoc(doc(db, 'users', 'alice'), { xp: deleteField(), updatedAt: serverTimestamp() }),
    );
    // Other settings still save while the server's copy is there.
    await assertSucceeds(
      updateDoc(doc(db, 'users', 'alice'), { locale: 'tr', updatedAt: serverTimestamp() }),
    );
    const profile = await getDoc(doc(db, 'users', 'alice'));
    expect(profile.data()).toMatchObject({ xp: 350, level: 3 });
  });
});

describe('everything else', () => {
  it('stays closed', async () => {
    await assertFails(setDoc(doc(guest('alice'), 'games', 'orbsurge'), { title: 'x' }));
    await assertFails(getDoc(doc(guest('alice'), 'usernames', 'pixelfox4821')));
    await assertFails(
      setDoc(doc(guest('alice'), 'users', 'alice', 'saves', 'orbsurge'), { data: 1 }),
    );
  });
});

describe('leaderboards', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'leaderboards/orbsurge/boards/season'), { periodKey: 's', top: [] });
      await setDoc(doc(db, 'leaderboards/orbsurge/boards/season/entries/u1'), { score: 10 });
      await setDoc(doc(db, 'leaderboards/orbsurge/seasons/s-2026-W43'), { top: [] });
      await setDoc(doc(db, 'sessions/abc'), { uid: 'u1' });
      await setDoc(doc(db, 'scoreFlags/abc'), { uid: 'u1' });
    });
  });

  it('can be read by anyone, including signed-out visitors', async () => {
    const visitor = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(visitor, 'leaderboards/orbsurge/boards/season')));
    await assertSucceeds(getDoc(doc(visitor, 'leaderboards/orbsurge/boards/season/entries/u1')));
    await assertSucceeds(getDoc(doc(visitor, 'leaderboards/orbsurge/seasons/s-2026-W43')));
  });

  it('cannot be written by players', async () => {
    const db = google('u1');
    await assertFails(setDoc(doc(db, 'leaderboards/orbsurge/boards/season'), { top: [] }));
    await assertFails(
      setDoc(doc(db, 'leaderboards/orbsurge/boards/season/entries/u1'), { score: 1e9 }),
    );
    await assertFails(deleteDoc(doc(db, 'leaderboards/orbsurge/boards/season/entries/u1')));
    await assertFails(setDoc(doc(db, 'leaderboards/orbsurge/seasons/x'), { top: [] }));
  });

  it('shows mode boards, their entries and archives like the default board (slice 5.62)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const path of [
        'leaderboards/lastconvoy/boards/season_last-stand',
        'leaderboards/lastconvoy/boards/all_last-stand',
        'leaderboards/lastconvoy/boards/all_last-stand/entries/u1',
        'leaderboards/lastconvoy/seasons/s-2026-W49_last-stand',
      ]) {
        await setDoc(doc(db, path), { periodKey: 'all', top: [], score: 10 });
      }
    });
    const visitor = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(visitor, 'leaderboards/lastconvoy/boards/season_last-stand')));
    await assertSucceeds(getDoc(doc(visitor, 'leaderboards/lastconvoy/boards/all_last-stand')));
    await assertSucceeds(
      getDoc(doc(visitor, 'leaderboards/lastconvoy/boards/all_last-stand/entries/u1')),
    );
    await assertSucceeds(
      getDocs(collection(visitor, 'leaderboards/lastconvoy/boards/all_last-stand/entries')),
    );
    await assertSucceeds(
      getDoc(doc(visitor, 'leaderboards/lastconvoy/seasons/s-2026-W49_last-stand')),
    );
    // Writing stays with the functions.
    const db = google('u1');
    await assertFails(
      setDoc(doc(db, 'leaderboards/lastconvoy/boards/all_last-stand/entries/u1'), { score: 1e9 }),
    );
    await assertFails(setDoc(doc(db, 'leaderboards/lastconvoy/boards/season_last-stand'), {}));
    await assertFails(setDoc(doc(db, 'leaderboards/lastconvoy/seasons/s-2026-W49_x'), {}));
  });

  it('refuses any other document id under leaderboards/', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const path of [
        'leaderboards/orbsurge/boards/weekly',
        'leaderboards/orbsurge/boards/season_Last Stand',
        'leaderboards/orbsurge/boards/season-x/entries/u1',
        'leaderboards/orbsurge/seasons/archive',
      ]) {
        await setDoc(doc(db, path), { top: [], score: 1 });
      }
    });
    const visitor = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(visitor, 'leaderboards/orbsurge/boards/weekly')));
    await assertFails(getDoc(doc(visitor, 'leaderboards/orbsurge/boards/season_Last Stand')));
    await assertFails(getDoc(doc(visitor, 'leaderboards/orbsurge/boards/season-x/entries/u1')));
    await assertFails(getDoc(doc(visitor, 'leaderboards/orbsurge/seasons/archive')));
    await assertFails(getDoc(doc(visitor, 'leaderboards/orbsurge')));
  });

  it("shows a player's level and character only through their board rows (slice 5.40)", async () => {
    await seed('u1', { xp: 1200, level: 5, characterId: 'zombie' });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'leaderboards/orbsurge/boards/all'), {
        periodKey: 'all',
        top: [{ uid: 'u1', username: 'PixelFox4821', score: 10, level: 5, characterId: 'zombie' }],
      });
    });
    const visitor = env.unauthenticatedContext().firestore();
    const board = await assertSucceeds(getDoc(doc(visitor, 'leaderboards/orbsurge/boards/all')));
    expect(board.get('top')[0]).toMatchObject({ level: 5, characterId: 'zombie' });
    // The profile they come from stays the owner's.
    await assertFails(getDoc(doc(visitor, 'users/u1')));
    await assertFails(getDoc(doc(google('u2'), 'users/u1')));
    await assertSucceeds(getDoc(doc(guest('u1'), 'users/u1')));
    // Only the functions write the level, on the profile and on the rows; the same player may
    // still change their character on their own profile.
    await assertFails(
      updateDoc(doc(guest('u1'), 'users/u1'), { level: 99, updatedAt: serverTimestamp() }),
    );
    await assertSucceeds(
      updateDoc(doc(guest('u1'), 'users/u1'), {
        characterId: 'soldier',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      updateDoc(doc(guest('u1'), 'leaderboards/orbsurge/boards/all'), {
        top: [{ uid: 'u1', username: 'PixelFox4821', score: 10, level: 99 }],
      }),
    );
  });

  it('keeps score sessions and flags private', async () => {
    const db = google('u1');
    await assertFails(getDoc(doc(db, 'sessions/abc')));
    await assertFails(setDoc(doc(db, 'sessions/new'), { uid: 'u1' }));
    await assertFails(getDoc(doc(db, 'scoreFlags/abc')));
  });
});

describe('votes and rankings', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'games/orbsurge'), { likes: 3, dislikes: 1 });
      await setDoc(doc(db, 'games/orbsurge/votes/u1'), { value: 1 });
      await setDoc(doc(db, 'games/orbsurge/daily/2026-10-26'), { started: 3 });
      await setDoc(doc(db, 'games/orbsurge/feedback/2026-10-26'), { count: 1 });
      await setDoc(doc(db, 'rankings/catalog'), { games: {} });
      await setDoc(doc(db, 'users/u1/stats/orbsurge'), { playSeconds: 90 });
    });
  });

  it('shows counters and rankings to everyone', async () => {
    const visitor = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(visitor, 'games/orbsurge')));
    await assertSucceeds(getDoc(doc(visitor, 'rankings/catalog')));
  });

  it('lets players read only their own vote and stats', async () => {
    const db = google('u1');
    await assertSucceeds(getDoc(doc(db, 'games/orbsurge/votes/u1')));
    await assertSucceeds(getDoc(doc(db, 'users/u1/stats/orbsurge')));
    const other = google('u2');
    await assertFails(getDoc(doc(other, 'games/orbsurge/votes/u1')));
    await assertFails(getDoc(doc(other, 'users/u1/stats/orbsurge')));
  });

  it("lists a player's own stats for the Most played page, never another player's", async () => {
    // The "Yours" tab (slice 5.27) reads the whole users/{uid}/stats collection.
    const mine = await assertSucceeds(getDocs(collection(google('u1'), 'users/u1/stats')));
    expect(mine.size).toBe(1);
    await assertSucceeds(getDocs(collection(guest('u1'), 'users/u1/stats')));
    await assertFails(getDocs(collection(google('u2'), 'users/u1/stats')));
    await assertFails(getDocs(collection(guest('u2'), 'users/u1/stats')));
    await assertFails(
      getDocs(collection(env.unauthenticatedContext().firestore(), 'users/u1/stats')),
    );
  });

  it('keeps votes, stats and counters server-written and feedback private', async () => {
    const db = google('u1');
    await assertFails(setDoc(doc(db, 'games/orbsurge/votes/u1'), { value: -1 }));
    await assertFails(setDoc(doc(db, 'games/orbsurge'), { likes: 999 }));
    await assertFails(setDoc(doc(db, 'users/u1/stats/orbsurge'), { playSeconds: 9999 }));
    await assertFails(getDoc(doc(db, 'games/orbsurge/daily/2026-10-26')));
    await assertFails(getDoc(doc(db, 'games/orbsurge/feedback/2026-10-26')));
    await assertFails(setDoc(doc(db, 'rankings/catalog'), { games: {} }));
  });

  it('keeps the slice 5.22 counters (starts, online, abandoned time) server-written', async () => {
    const db = google('u1');
    for (const data of [
      { starts: 99 },
      { onlinePlays: 99 },
      { abandonedSeconds: 9999 },
      { lastOnlineMatch: 'table:ABC234:1' },
    ]) {
      await assertFails(setDoc(doc(db, 'users/u1/stats/orbsurge'), data, { merge: true }));
      await assertFails(setDoc(doc(db, 'users/u1/stats/newgame'), data));
    }
    await assertFails(
      setDoc(doc(db, 'games/orbsurge/daily/2026-10-26'), { onlineStarted: 9 }, { merge: true }),
    );
    await assertFails(setDoc(doc(db, 'sessions/s1'), { status: 'abandoned' }));
  });
});

describe('stats/achievements', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'stats/achievements'), {
        players: 40,
        counts: { 'first-run': 40, champion: 1 },
        updatedAt: Timestamp.now(),
      });
      await setDoc(doc(db, 'stats/secret'), { value: 1 });
    });
  });

  it('can be read by anyone, including signed-out visitors', async () => {
    await assertSucceeds(
      getDoc(doc(env.unauthenticatedContext().firestore(), 'stats/achievements')),
    );
    await assertSucceeds(getDoc(doc(guest('alice'), 'stats/achievements')));
    await assertSucceeds(getDoc(doc(google('bob'), 'stats/achievements')));
  });

  it('cannot be written from a client, by players or admins', async () => {
    const forged = { players: 1, counts: { champion: 1 }, updatedAt: serverTimestamp() };
    await assertFails(setDoc(doc(guest('alice'), 'stats/achievements'), forged));
    await assertFails(updateDoc(doc(google('bob'), 'stats/achievements'), { players: 1 }));
    await assertFails(deleteDoc(doc(google('bob'), 'stats/achievements')));
    await assertFails(
      setDoc(doc(env.unauthenticatedContext().firestore(), 'stats/achievements'), forged),
    );
    await assertFails(
      updateDoc(doc(google('boss', { admin: true }), 'stats/achievements'), { players: 1 }),
    );
  });

  it('keeps the rest of stats/ closed', async () => {
    await assertFails(getDoc(doc(google('bob'), 'stats/secret')));
    await assertFails(getDocs(collection(google('bob'), 'stats')));
    await assertFails(setDoc(doc(google('bob'), 'stats/other'), { value: 1 }));
  });
});

describe('admin reads', () => {
  const admin = () => google('boss', { admin: true });

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'scoreFlags/s1'), { uid: 'u1', status: 'pending' });
      await setDoc(doc(db, 'sessions/s1'), { uid: 'u1' });
      await setDoc(doc(db, 'games/orbsurge/feedback/2026-10-26'), { count: 1 });
      await setDoc(doc(db, 'games/orbsurge/daily/2026-10-26'), { started: 1 });
      await setDoc(doc(db, 'games/orbsurge/votes/u1'), { value: -1, comment: 'meh' });
      await setDoc(doc(db, 'users/u1'), { username: 'PixelFox4821' });
      await setDoc(doc(db, 'users/u1/stats/orbsurge'), { playSeconds: 90 });
      await setDoc(doc(db, 'usernames/pixelfox'), { uid: 'u1' });
      await setDoc(doc(db, 'voteRate/u1'), { changes: 1 });
    });
  });

  it('lets admins read the review queues and player profiles', async () => {
    const db = admin();
    for (const path of [
      'scoreFlags/s1',
      'sessions/s1',
      'games/orbsurge/feedback/2026-10-26',
      'games/orbsurge/daily/2026-10-26',
      'games/orbsurge/votes/u1',
      'users/u1',
      'users/u1/stats/orbsurge',
      'usernames/pixelfox',
    ]) {
      await assertSucceeds(getDoc(doc(db, path)));
    }
  });

  it('gives admins no writes and keeps the rest private', async () => {
    const db = admin();
    await assertFails(setDoc(doc(db, 'scoreFlags/s1'), { status: 'approved' }));
    await assertFails(setDoc(doc(db, 'users/u1'), { username: 'Hacked' }));
    await assertFails(getDoc(doc(db, 'voteRate/u1')));
    await assertFails(getDoc(doc(db, 'users/u1/library/state')));
    const player = google('u2');
    await assertFails(getDoc(doc(player, 'usernames/pixelfox')));
    await assertFails(getDoc(doc(player, 'users/u1')));
  });
});
