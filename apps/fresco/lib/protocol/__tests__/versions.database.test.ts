import { beforeEach, describe, expect, it } from 'vitest';

import { prisma } from '~/lib/db';
import { type Prisma } from '~/lib/db/generated/client';

import { lineageIdOf, lineageWhere, versionNumberOf } from '../lineage';
import { fillInRoot, lockProtocolHash, withLineageLock } from '../lineageLock';
import { resolveLiveVersion } from '../liveVersion';

const day = (dayOfMonth: number) => new Date(Date.UTC(2026, 0, dayOfMonth));

const createVersion = (
  id: string,
  columns: Partial<Prisma.ProtocolUncheckedCreateInput> = {},
) =>
  prisma.protocol.create({
    data: {
      id,
      hash: `hash-${id}`,
      name: 'Study',
      schemaVersion: 9,
      importedAt: day(1),
      lastModified: day(1),
      stages: [],
      codebook: {},
      ...columns,
    },
  });

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

beforeEach(async () => {
  await prisma.protocol.deleteMany();
  await prisma.appSettings.deleteMany();
});

describe('the lineage of a row', () => {
  it('is its own, at version 1, for a row without version columns', () => {
    expect(lineageIdOf({ id: 'a', lineageId: null })).toBe('a');
    expect(versionNumberOf({ versionNumber: null })).toBe(1);
  });

  it('is the one stored, for any other row', () => {
    expect(lineageIdOf({ id: 'b', lineageId: 'a' })).toBe('a');
    expect(versionNumberOf({ versionNumber: 2 })).toBe(2);
  });

  it('selects every version of one lineage and nothing else', async () => {
    await createVersion('a');
    await createVersion('b', { lineageId: 'a', versionNumber: 2 });
    await createVersion('other');

    const versions = await prisma.protocol.findMany({
      where: lineageWhere('a'),
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    expect(versions).toEqual([{ id: 'a' }, { id: 'b' }]);
  });
});

describe('resolveLiveVersion', () => {
  it('gives a row without version columns itself', async () => {
    await createVersion('old');
    await createVersion('other', { importedAt: day(5) });

    expect(await resolveLiveVersion('old')).toEqual({
      id: 'old',
      lineageId: 'old',
      versionNumber: 1,
    });
  });

  it('gives the latest version for the id of any version', async () => {
    await createVersion('a');
    await createVersion('b', {
      lineageId: 'a',
      versionNumber: 2,
      liveSince: day(2),
    });

    const live = { id: 'b', lineageId: 'a', versionNumber: 2 };
    expect(await resolveLiveVersion('a')).toEqual(live);
    expect(await resolveLiveVersion('b')).toEqual(live);
  });

  it('gives version 1 again after it was made live again', async () => {
    await createVersion('a', {
      lineageId: 'a',
      versionNumber: 1,
      liveSince: day(3),
    });
    await createVersion('b', {
      lineageId: 'a',
      versionNumber: 2,
      liveSince: day(2),
    });

    expect(await resolveLiveVersion('b')).toMatchObject({ id: 'a' });
  });

  it('gives the greater version number when both became live at once', async () => {
    await createVersion('a', { liveSince: day(2) });
    await createVersion('b', {
      lineageId: 'a',
      versionNumber: 2,
      liveSince: day(2),
    });

    expect(await resolveLiveVersion('a')).toMatchObject({ id: 'b' });
  });

  it('gives null for an unknown id', async () => {
    await createVersion('a');
    expect(await resolveLiveVersion('missing')).toBeNull();
  });

  it('sees the rows of the transaction that it is given', async () => {
    await createVersion('a');
    await prisma.$transaction(async (tx) => {
      await tx.protocol.create({
        data: {
          id: 'b',
          lineageId: 'a',
          versionNumber: 2,
          liveSince: day(2),
          hash: 'hash-b',
          name: 'Study',
          schemaVersion: 9,
          lastModified: day(2),
          stages: [],
          codebook: {},
        },
      });
      expect(await resolveLiveVersion('a', tx)).toMatchObject({ id: 'b' });
      expect(await resolveLiveVersion('a')).toMatchObject({ id: 'a' });
    });
  });
});

describe('withLineageLock', () => {
  it('loses none of 20 increments made at the same time', async () => {
    await createVersion('a', { description: '0' });

    await Promise.all(
      Array.from({ length: 20 }, () =>
        withLineageLock('a', async (tx) => {
          const row = await tx.protocol.findUniqueOrThrow({
            where: { id: 'a' },
          });
          await tx.protocol.update({
            where: { id: 'a' },
            data: { description: String(Number(row.description) + 1) },
          });
        }),
      ),
    );

    expect(
      await prisma.protocol.findUniqueOrThrow({ where: { id: 'a' } }),
    ).toMatchObject({ description: '20' });
  });

  it('does not make one lineage wait for another', async () => {
    await withLineageLock('a', async () => {
      expect(await withLineageLock('b', () => Promise.resolve('done'))).toBe(
        'done',
      );
    });
  });

  it('gives the lock back when its work fails, and undoes that work', async () => {
    await createVersion('a');
    await expect(
      withLineageLock('a', async (tx) => {
        await tx.protocol.delete({ where: { id: 'a' } });
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');

    expect(await withLineageLock('a', (tx) => tx.protocol.count())).toBe(1);
  });
});

describe('lockProtocolHash', () => {
  it('makes a second import of the same content wait for the first', async () => {
    const finished: string[] = [];
    let second: Promise<void> | undefined;

    await prisma.$transaction(async (tx) => {
      await lockProtocolHash(tx, 'same');
      second = prisma.$transaction(async (other) => {
        await lockProtocolHash(other, 'same');
        finished.push('second');
      });
      await prisma.$transaction(async (other) => {
        await lockProtocolHash(other, 'different');
        finished.push('different');
      });
      await wait(200);
      finished.push('first');
    });
    await second;

    expect(finished).toEqual(['different', 'first', 'second']);
  });
});

describe('fillInRoot', () => {
  it('writes the version columns of a row that has none, once', async () => {
    await createVersion('a', { importedAt: new Date('2026-01-02T03:04:05Z') });
    await prisma.$transaction((tx) => fillInRoot(tx, 'a'));

    const filled = {
      lineageId: 'a',
      versionNumber: 1,
      importedAt: new Date('2026-01-02T03:04:05Z'),
      publishedAt: new Date('2026-01-02T03:04:05Z'),
      liveSince: new Date('2026-01-02T03:04:05Z'),
    };
    expect(
      await prisma.protocol.findUniqueOrThrow({ where: { id: 'a' } }),
    ).toMatchObject(filled);

    await prisma.protocol.update({
      where: { id: 'a' },
      data: { liveSince: day(9) },
    });
    await prisma.$transaction((tx) => fillInRoot(tx, 'a'));
    expect(
      await prisma.protocol.findUniqueOrThrow({ where: { id: 'a' } }),
    ).toMatchObject({ ...filled, liveSince: day(9) });
  });
});
