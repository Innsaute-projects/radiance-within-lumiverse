# Fame & Infamy — UI and knowledge contract

Fame & Infamy is the `reputation` destination under Extension Configuration. It is separate from World State, response blocks, Family Tree and Building Layout. This is a browser-local UI and record-validation foundation. Automatic story extraction, NPC knowledge reasoning and native bot/chat/branch binding remain later integration work.

## Reader experience

Use a compact audience selector (who is viewing the player), an overview of recognition/fame/infamy, known deeds, bounty notices, rumors/news and public occupation/family/connections. Keep the established navy, slate and gold UI, with restrained warm red for infamy and bounties. Do not add another rail category or global feature toggle.

The public overview must never list an unwitnessed, unshared or unattributed deed merely because the player or narrator knows it. Do not store such events in reputation records or add a hidden-deeds counter that leaks them. A private event can become public later only through an established evidence/revelation and dissemination path. A lone dragon kill is not automatically a famous feat; later verified evidence reported to a reachable audience may create a new public update.

Show who knows each entry, its named source, how it spread, story date and certainty. Sources and dates are narrative records, not browser-clock facts. Rumors remain separate from confirmed deeds. A confirmed bounty means the notice exists, not that its accusation is true. Family and occupation fields are public claims with their own sources; never copy private Family Tree, Notebook or character-card details automatically.

## State and schema

```js
'reputation.subjectName': '{user}'
'reputation.activeAudienceId': 'northbridge'
'reputation.audiences': [{ id, name, kind: 'place' | 'faction' | 'circle', description }]
'reputation.records': [{
  id, eventId, kind: 'deed' | 'rumor' | 'news' | 'bounty' | 'profile',
  title, summary, storyDate, audienceIds: [],
  reported: true,
  attribution: 'identified' | 'alleged',
  certainty: 'confirmed' | 'unverified' | 'disputed' | 'debunked',
  impact: 'positive' | 'negative' | 'mixed' | 'neutral',
  significance: 'minor' | 'notable' | 'major',
  source: {
    kind: 'witness' | 'evidence' | 'official' | 'hearsay' | 'self',
    name, detail,
    channel: 'word_of_mouth' | 'notice' | 'press' | 'broadcast' | 'organization'
  },
  // Present only for the corresponding kind:
  bounty: { amount, currency, issuer, jurisdiction, terms, status: 'active' | 'paid' | 'withdrawn' | 'expired' },
  profile: { type: 'occupation' | 'family' | 'connection', name, relation }
}]
```

All IDs are bounded, safe strings. Records and text lengths are bounded. Empty arrays remain empty, without restoring samples. `eventId` defaults to the stable record ID for local manual entries; the later native adapter must supply a stable underlying event identity for deduplication.

## Publication rules

1. All records require `reported === true`, at least one valid explicit audience, a named source, a nonempty evidence/account description and an allowed dissemination channel. No-source/private/unshared records fail strict save/import and are dropped by tolerant normalization.
2. Confirmed records require identified attribution and a witness, evidence or official source. Hearsay and self-claims cannot confirm themselves. Alleged identity remains uncertain.
3. Deeds require confirmed, identified knowledge. Uncertain allegations belong in rumors/news, not known feats. Rumors use unverified/disputed/debunked certainty and never become confirmed feats automatically.
4. Profile records require confirmed public attribution. Unverified family/occupation/connection claims belong in rumors.
5. Bounty notices require their issuer, amount/currency, jurisdiction, terms and status. They do not automatically change guilt, morality or infamy. Confirmed bounty status requires an official source. Only confirmed, identified, active notices enter established totals. Preserve currency separation and do not sum unrelated currencies. Reposted notices with the same eventId, issuer, jurisdiction and currency must not multiply a reward for an overlapping audience; edit the existing notice when its status changes.
6. Only explicit recipient audiences see an entry; no automatic global propagation, parent-scope inheritance or audience-name matching. A news story repeating a deed must not multiply its reputation effect.
7. A confirmed deed may receive different audience reactions through records with the same eventId but disjoint audiences. Reject duplicate deed eventId/audience pairs; edit the existing record instead of counting it twice.
8. Debunked and disputed reports remain labeled and do not contribute to confirmed reputation indices. Debunked reports leave the current uncertain-story count while remaining visible as labeled history. Manual deletion/editing must recompute projections from the surviving records.
   The player can join two audiences that are one group (`joinGroups`): the older one stays, `also` keeps the other names, up to 8, and what had reached both counts once.

   The story's own names meet without that (`partsOf`, `sameGroup` and `findGroup` in `ui/reputation-tracking.js`):
   - Words that only say that a group is a group (`GENERIC`) and words for some of its own people (`PART`: brokers, clerks, elders) are left out where the name also has a word for an organization (`BODY`): "Land of Rivers underworld brokers" is "Land of Rivers underworld". A place has none, so a village's leaders are not its villagers, and "the Guild of Smugglers" keeps its name.
   - `SAME_WORD` holds words for the same people, and the order of words does not matter. A shorter name finds the one fuller name it fits, not rivals, victims or another place's people.
   - When the story names some of a group first and the whole group later, the group takes the name of the whole; `also` keeps the old one. A name given by hand stays.
   - Stored groups that are one by these rules are joined when a chat is read (`tidyGroups`), unless both were named by hand.
   - A name alone cannot always tell. Two names that may be two groups stay two, because a join cannot be taken back; the player can join them on the page.

These rules validate declared evidence and disclosure metadata. They cannot prove that a freely typed witness account is true. The native story adapter must establish and validate provenance before creating these records.

## Preview indices

Derive scores separately for the selected audience. Confirmed deeds have local preview weights: minor 4, notable 12, major 25, capped at 100. Positive deeds add Fame; negative deeds add Infamy. Mixed (divisive) and neutral deeds add neither: until 0.6.16 a mixed deed added half to each, so one evil deed could bring both titles. The story is only offered admired, condemned and neutral, one side for a group. Keep both indices visible; they do not cancel one another. Rumors, news repeats, profiles and bounties do not add Fame or Infamy.

Recognition is a separate audience-local index from distinct confirmed public eventIds, using the same weights and maximum weight per event; it is not a percentage of the world population. Label levels 0 Unknown here, 1–14 Known to a few, 15–39 Known locally, 40–69 Well known, 70–100 Famous here. When confirmed recognition is zero but this audience has unverified or disputed reports (including uncertain bounty notices), show “Only unconfirmed reports” instead of “Unknown here”; the index remains zero. Debunked-only history does not create recognition. Explain the manual preview scoring briefly in the knowledge-rules help, without presenting it as a live tracker.

## The notices under a reply

- `ui/infamy.js` compares the records before and after each reply (`namesNow`, `turnLines`) and gives one line per thing that changed: `title`, `deeds`, `rumors`, `bounty`, `tie`. A line with `good: true` belongs to the green pane (`ui/fame-notice.js`), one without it to the red pane (`ui/infamy-notice.js`). Both panes are written by `paneOf`.
- Only records with `attribution: 'identified'` count. `impact: 'negative'` is red, `'positive'` green, `'mixed'` brings none, and `'neutral'` only a tie. A title counts from the third one up (Distrusted, Respected), and only when it rises. A deed that becomes disputed is no new rumor.
- A bounty is green when `bounty.side` is `'enemies'`, otherwise red. The story says it with `Side:`; without that word the issuer's name decides (`sideOf` in `ui/reputation-tracking.js`), and an unknown issuer counts as the law.
- A deed without `Seen as` is `'neutral'`: it is kept, but brings neither points nor a notice until the story says how people see it.
- `SAYINGS` holds every wording with what it needs: `here` or `away` (whether the story's place at that reply names a group that heard), `place` (the group is one of a place), `wide` or `narrow` (the public, or three groups and more), `girls` or `men`, `warm` or `known` (an admired or an ordinary tie). The wording is the next that fits after the last one of the same kind, and its number is kept on the line as `say`. New wordings go at the end of a list, so kept numbers stay right.
- `admirersOf(pronouns, persona)` gives `'girls'`, `'men'` or `''`: the pronouns of the Settings page first, then the persona's own words, and never `'men'` for a persona under 18.
- `sexIn` and `mayBeMinor` read the persona. Without an age that is said, any number that could be one keeps the men's line away: it is missed less than it would hurt.
- `projectFame` collects the lines as `view.turns`, `[{ key, lines }]`, by the reply's key. `'reputation.turns'` keeps the newest 40 when an own edit takes the replies into the records. The host shows a turn only while its reply is in the chat (`turns()` in `native-reputation.js`). `turnsOf` there reads them anew only when a report, its time or place, a setting or the player changed.
- The reply that writes down what people already knew brings no notice, except for lines it ends with `New: yes`.
- `host-character-state.js` puts them below the rival notices and above the quests', red before green.
- `'reputation.infamyNotices'` and `'reputation.fameNotices'` (both default true) are the switches. While both are off, the prompt does not ask for `Organization`, the view of a tie, `Side`, or `New`.
- A tie whose name or role stands against a group (`APART` in `ui/reputation-tracking.js`: rival, prisoner, enemy, former and the like) has no organization, so it brings no notice.
- `profile.organization` (at most 80 characters) and `bounty.side` (`'lawful'` or `'enemies'`) are optional.

## Source modules and agreed API

- `dist/reputation-model.js`: defaults, strict/tolerant publication gates, audience projections and preview indices.
- `dist/reputation.js` / `.css`: page, audience selector/editor, subject-name edit, kind-specific public-update editors, record details, corrections/removal and knowledge help.
- `dist/main.js`, `dist/workspace-state.js`, `dist/index.html`: shell, save/import normalization and styles.

```js
reputationDefaults
REPUTATION_LIMITS
RECORD_KINDS       // [{ id, label }]
SOURCE_KINDS       // [{ id, label }]
CHANNELS          // [{ id, label }]
normalizeReputationAudiences(value, { strict = false } = {})
normalizeReputationRecords(value, audiences, { strict = false } = {})
getReputationAudiences(state)
getReputationRecords(state)
getActiveReputationAudience(state)
reputationView(state, audienceId = '')
// view: { audience, records, byKind:{deed:[],rumor:[],news:[],bounty:[],profile:[]},
// fameScore, infamyScore, recognitionScore, recognitionLabel,
// fameLabel, infamyLabel, activeBounties:[], bountyTotals:[{currency,amount}],
// publicProfile:[], knownFeats:[], buzzCount }
```

The view must apply the publication gate even when called with malformed/raw state. It must not expose rejected records, their titles, summaries, private-source descriptions or hidden counts.

Page exports: `renderReputation(state)`, `handleReputationAction(name, el, api)`, `handleReputationKeydown(event, api)`, `invalidateReputationTransientState()`. Use `reputation:*` actions and the shell API `{state,render,changed,toast,modal,closeModal,navigate}`. Reset and successful whole-workspace import invalidate open drafts/selections. Editors capture the current audience and records snapshot/epoch so stale forms cannot overwrite newer data or leak into another audience. Whole-workspace export/import persists this feature; no new standalone import format is needed.

## Native integration requirements

- Scope records by stable player identity/alias, bot, chat and branch. Do not identify disguised or anonymous actors without established evidence.
- Establish whether a witness could perceive the event, recognized the player, survived or retained the account, and actually conveyed it. Mere presence is not enough.
- Treat discoveries, trophies, recordings and official investigations as possible later evidence, with separate attribution and reporting. Player statements are claims until corroborated.
- Propagate information only along established communication routes and story-time delays to explicit audiences. Distant groups do not instantly know local events; isolation, censorship and unreliable messengers matter.
- Assess reactions from each audience's interests and values. The same deed can earn admiration from one group and condemnation from another. Legal suspicion, bounties, fame and moral truth are separate.
- Keep rumors, uncertainty, mistaken identities, false news and corrections explicit. Revoke only effects actually invalidated by a correction; never silently rewrite historical reports into facts.
- Deduplicate repeated narration/news of the same act. Journal changes for message edits, swipes, deletes and branches, preserve manual corrections and recompute derived indices without accumulating replayed events.
- Use only the public projection appropriate to a specific NPC's audience and knowledge. Never inject private events, Notebook secrets or unannounced family ties as public reputation context. The operator UI's provenance and full recipient map are editorial metadata; a native NPC prompt must also remove source identities, distribution details and explanations that the NPC itself has not learned.
