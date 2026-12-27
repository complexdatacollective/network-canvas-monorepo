import { parse } from 'superjson';

import { requirePageAuth } from '~/lib/auth/guards';
import { getAppSetting } from '~/queries/appSettings';
import {
  getParticipantsForSelect,
  type GetParticipantsForSelectQuery,
} from '~/queries/participants';

import OverviewPage from '../../_versions/OverviewPage';

export default async function OverviewRoute() {
  await requirePageAuth();
  const [participants, allowsAnonymous] = await Promise.all([
    getParticipantsForSelect(),
    getAppSetting('allowAnonymousRecruitment'),
  ]);
  return (
    <OverviewPage
      participants={parse<GetParticipantsForSelectQuery>(participants).map(
        ({ id, identifier, label }) => ({ id, identifier, label }),
      )}
      allowsAnonymous={allowsAnonymous}
    />
  );
}
