# Changelog

## 0.16.0

Moved to Radiance Within 0.9.0, from 0.7.1, with its 0.8.0 and 0.8.1. Its own words are in `upstream/CHANGELOG.md`.

- **Phones and tablets.** The World State window and the workspace fill the screen of a phone, upright and on its side. The back gesture closes them, where
  the browser supports that. Quick access stays on the screen and scrolls. Pages, dialogs and notices fit screens down to 320 pixels wide, and small
  buttons take taps from a little around them. It goes by the size of the window, so a small window on a computer has it too.
- **The story decides the date, the time and the season.** Every reply says all three, and where a reply shows its reader another date or time than its
  hidden update, the one you see counts. An earlier time, "two weeks later" and a night that passes midnight are understood now.
- **The chat outweighs every record.** Where World State, Bonds, Quests or any other system disagrees with what the chat has shown, the chat is right and
  the record is corrected. What you set by hand holds.
- **The Family Tree follows how its people change.** Characters made in your story have cards in sections; growing, a new tattoo or a learned skill is
  written down by itself, with its story date. Once a story month the AI is asked what changed. Death and divorce are handled, and you can say whom
  somebody likes the most.

The instructions sent to the AI are about 170 tokens longer, and each reply writes two or three short lines more.

## 0.15.0

Moved to Radiance Within 0.7.1, from 0.7.0. Its own words are in `upstream/CHANGELOG.md`.

- **Stamina and Mana have notices of their own** under a reply, as either falls to 60, 30 and 10 percent and when it is full again. Older replies of a
  chat show theirs too. The switch "Body State notices" turns them off as well. They cost no tokens.
- **A repair:** in a room upstairs, "a door to the upstairs hallway" no longer gives the building one more floor on the plan.

## 0.14.0

Moved to Radiance Within 0.7.0, from 0.6.25. Its own words are in `upstream/CHANGELOG.md`.

- **The Building Layout is overhauled.** Every room gets its own size, shape, furniture and story, taken from the roleplay, and keeps up with it. The
  plan opens on the room you are in; "Whole building" shows the rest, with the ground around it.
- **The AI describes each room once, in hidden lines of its reply,** and is shown the room the scene is in. No extra requests are made.
- **Your saved plans stay.** They get the new detail when the story is in a room again. What you changed by hand stays as you left it.
- **"Continue in a new chat"** takes the rooms along.

The instructions sent to the AI are about 600 tokens longer, plus 200 to 400 for the room the scene is in. A reply that describes a new room is 300 to
500 tokens longer, once. None of it is sent while the Building Layout, the World State or its Location is off.

## 0.13.0

Moved to Radiance Within 0.6.25, from 0.6.24. Its own words are in `upstream/CHANGELOG.md`.

- **All trackers are in English,** whatever language you play in. The story language on the Settings page is for the roleplay only: narration, dialogue
  and the lines inside the story keep it.
- **Older chats turn English as you play on.** Names, abilities, places, outfits and the like that were saved in another alphabet are asked for once more,
  in English. Names of things you already carry and your own character's name stay as they are.
- **People are still found in the story** when it spells their names differently, such as "Медея" for Medea.

If you wrote a preset of your own that asks for panels or hidden updates in the story's language, that sentence no longer counts, and you can take it out.
An English story gets one short line more in its instructions.

## 0.12.0

Moved to Radiance Within 0.6.24, from 0.6.23. Its own words are in `upstream/CHANGELOG.md`.

- **Fame & Infamy tells good deeds from bad ones, whoever asked for them.** What an organization thinks of you is now its own "Standing with them",
  from Hated to Honored. Fame and Infamy are what ordinary people make of a deed: a killing for a mafia pleases the mafia and is no Fame.
- **Whether an organization is lawful or criminal** comes from its lorebook entry first, then from the story. You can set it on the page. The port reads
  the lorebooks of the chat, the character, your persona and those that are on everywhere, with the "world_books" permission it asks for already.
- **The whole world can come to know you:** once five settlements think something of you, or by one extraordinary deed.
- **A name fades** by one step for every 30 story days without a notable deed.
- **Nicknames:** a settlement can call you by a name of its own, good or bad. You can write, change or remove each.
- **Older chats** keep everything. Fame that came from criminals is now standing with them.

The instructions sent to the AI are about 150 to 200 tokens longer.

## 0.11.2

What a search for bugs in what the AI is told has found. (0.11.1 is only on the branch `beating-wound`.)

- **Groups:** the first reply after your message no longer counts that message too early, such as "1 message ago" for "in the last message".
- **"Edit and send" without a branch** no longer tells the AI what happens later in the chat.
- **Another persona:** a message sent right after choosing one no longer sends old text of that persona's own blocks along.
- **Hidden blocks in old replies** also stay out when Lumiverse has changed the reply first, by its "HTML tags" filter or by closing a color tag that was left
  open. (In rare cases some words of an old block can still stay in a story reply.) With that filter on, a secret of the Notebook could reach Impersonate when the AI had not closed the block it stood in.
- **"Request update on next reply"** is no longer lost when you hide a message, and is dropped when you delete the version of the reply it was asked at, as in the original.
- **"Open in the Background":** when there is no room beside the chat, the note on the World State page now names the setting that makes some: Chat Width, in
  Lumiverse's settings under Chat.

## 0.11.0

Moved to Radiance Within 0.6.23, from 0.6.20. Its own words are in `upstream/CHANGELOG.md`.

- **Blood, Stamina and Mana follow what happens to you.** The AI is told what a wound, an effort or a rest costs. When a reply says nothing of the
  blood while a wound bleeds, it is taken off anyway, and the note under the trackers says "Estimated". This also counts in replies you already
  have, so the blood in a running story can be lower than before.
- **Body State notices come only for something new:** a new wound, one that gets worse, or blood that runs low. No more reminders, a lost eye no longer
  warns of death, and some 20 wordings such as "severe headache" are no longer taken for a grave wound.
- **Planted Seeds plants the canon events of your lorebook.** When the story is in an arc whose entry lists its events with their days, the AI is given
  the next ones in order. It reads the lorebooks of the chat, the character, your persona and those that are on everywhere, and needs the
  "world_books" permission, which the port asks for already.
- **Seeds in play can be opened and edited** on the World State page. They stay sealed until you choose to.
- **Seeds that have ended** are named to the AI for 12 more messages, so that they are not planted again, and then no more.

The instructions sent to the AI are longer: about 120 tokens for the scale, and about 400 while canon events are being given.

The original's lists of your own presets and writing styles belong to its Dev mode, which the port does not have.

## 0.10.0

Moved to Radiance Within 0.6.20. Its own words are in `upstream/CHANGELOG.md`.

- **Body State remembers how a wound was told.** One told in a single phrase, such as "deep stab wound bleeding between your fingers", kept its
  bleeding but lost the phrase. And a new wound kept the old note of the healthy part, such as "back at the save point". For what the story
  tells from now on, the page and the AI get the right note.
- **The heartbeat notices** of 0.9.3 are in the original now, so the port uses the original's again. They look the same.

The fixed instructions sent to the AI are the same; only the notes of your wounds in them can differ.

## 0.9.3

- **Body State notices have a new look.** Instead of a pane of breaking glass, the notice under a reply that hurt you is one smear of black ink with
  a heart and its beat on it. The graver the wound, the more red is in the ink, and the worse the heart goes: calm, then racing, then wild with a
  stop in it. A new one is painted in once. From stage 2 on the picture slips now and then. The heartbeat stands where the title
  "Body State" was. The line, the link under it, and when a notice comes are as before.
  If your system is set to reduce motion, nothing moves. The same look is meant for the original too.

The instructions sent to the AI are the same.

## 0.9.2

- **Quick access on an iPhone** no longer hangs above the message box once the keyboard is gone. While it is open it stays with the box, whatever
  moves that. Tried with a simulated keyboard, not on a real iPhone.

## 0.9.1

A repair of the port alone; the original does not have this fault.

- **The chat no longer jumps while you scroll back.** When a reply came back into view, its Character State bar and notices arrived a moment
  after it, and everything you were reading moved down by their height. Seen most on a phone.

The instructions sent to the AI are the same.

## 0.9.0

Moved to Radiance Within 0.6.19, which repairs what did not fit on a phone. Its own words are in `upstream/CHANGELOG.md`.

- **Quick access** stays open on a phone when the keyboard goes away, and on Android moves with the message box. Turning the phone still closes it.
  Not tried on a real phone. On an iPhone it could then hang above the box, which 0.9.2 mends.
- **Bonds:** the nine titles of Standing stand in a list on a phone, so no word is split. The port's own repair of the trackers is gone, as the
  original has the same one now.
- **World State:** "Back to 100%" is in reach at every size of "Open in the Background", and "Changed this reply" leaves out its preview where
  there is no room for it.
- **Fame & Infamy:** the "as seen by" list stays on the screen, and long titles stay whole.
- **Inventory:** the item cards stay inside their panel, and an item's buttons are larger on a touch screen.
- **NPC Relationships and Family Tree:** two people fit on the map side by side, a larger map opens on the chosen couple and says that you can
  swipe it, and the tree opens with as many of your relatives in sight as fit.
- **Settings and search:** the systems stand in one column on a phone. In the search results the category has a line of its own, on a computer too.

The instructions sent to the AI are the same.

## 0.8.0

Moved to Radiance Within 0.6.18: Body State tells you under the reply when your body needs you. Its own words are in `upstream/CHANGELOG.md`.

- **Body State notices.** A pane of glass under the reply that hurt you, with one line of how it feels and a line that opens the Body State page.
  The graver the wound, the more broken the glass: blue for one worth knowing of, blue running into red for a serious one, red splinters for
  one that can kill. Small cuts and bruises bring none.
  - It comes when a wound is new or gets worse. While you leave it untreated, a serious one comes back every 5 replies and a deadly one every 2.
  - A reply has one pane, for the worst wound. Only a rival's notice stands above it.
  - Under the newest message of the chat a drop of blood falls now and then, or the pane beats like a heart. Both stay still if your system is set to
    reduce motion.
  - Chats you already have show them too, under the replies that hurt you.
  - "Body State notices" on the Body State page switches them off.
- **Poisoned** is a new condition on the Body State page. The story can report it, and you can set it yourself.

The instructions cost about 5 tokens more in each reply, with Body State off none.

## 0.7.0

Moved to Radiance Within 0.6.17, which repairs two things in Fame & Infamy. Its own words are in `upstream/CHANGELOG.md`.

- **One group under one name.** A group and its own people, such as "Land of Rivers underworld" and "Land of Rivers underworld brokers", are
  one group now, with everything both had heard. Groups doubled earlier are joined too, and a join cannot be taken back. Two groups you
  added yourself stay apart, and "Join with…" on the page is there for those the names do not tell.
- **An evil deed no longer brings fame.** A divisive deed counts for neither side, so a title that came only from such deeds goes away; the
  deeds stay listed, and you can set one to Condemned or Admired. In one reply a group is told of on one side only.
- **Groups that see one deed in different ways each keep their own view,** so the same deed can be admired by one and condemned by another.
- **More wordings are understood,** such as "far from heroic" or "he lost their trust". The view of a deed already in a chat can change with it.

The instructions cost about 45 tokens more in each reply, with Fame & Infamy off none.

## 0.6.1

- Fixed: on a phone, the Bonds page wrote what each tracker measures one letter to a line, and "Edit trackers" cut off their names.
- One of the port's own tests ("the drawer tab") waits for the text it reads, instead of for a fixed time.

## 0.6.0

Moved to Radiance Within 0.6.16, with everything from 0.6.9 on. All of its changes are in `upstream/CHANGELOG.md`.

- **New notices under a reply,** each only while its system is on:
  - *Quests:* a sheet of parchment when you accept, complete or fail one.
  - *Rivals:* somebody wants to become your rival, and you can Accept or Deny right there.
  - *Infamy:* a pane of cracked red glass when people think worse of you.
  - *Fame:* a pane of green glass when they think better of you. The Fame & Infamy page has a switch for each of the two.
- **Notices are as large as the chat's text** and follow Lumiverse's Font Scale. The notice of a new Standing is a little smaller than before.
- **People stay where they are** in Building Layout when a reply only describes them in other words.
- **A deed nobody is said to admire or condemn brings no fame,** so a title can drop a step after this update.
- **After a change by hand, several replies can be taken back,** not only the newest.
- Bonds tells the AI of the ten people whose bonds changed last, instead of the ten you met first.
- Branches, imports and "Continue in a new chat" keep more of what belongs to them.
- Faster in long chats.

Some Fame lines go by your pronouns: those on the Settings page, or else what your persona's description says. The pronouns in Lumiverse's
persona editor cannot be read by an extension.

The new instructions cost about 30 tokens more in each reply, with both Fame & Infamy notices off none.

## 0.5.0

Moved to Radiance Within 0.6.8, with 0.6.7 in it. All of its changes are in `upstream/CHANGELOG.md`.

- **A notice when your Standing with somebody gets a new title.** Under the reply that changed it, above Character State, a small green or
  red panel says "Your standing with Emilia has changed to Familiar". Point at it to see the title before and why it changed. It is off
  when Standing is off.
- **World State: nobody without an outfit any more.** Every reply asks for every detail, and names what is still missing for whoever is in
  the scene. Other people have a condition too.
- **Items say what they are.** You see it under the item and can edit it there.
- **Mana, stamina, blood and your own trackers say why they changed** and how that shows, on Body State.
- Long outfits, positions, conditions and opinions are no longer cut off after 160 letters, and outfits, hands and places are read better.
- Fixed: the workspace missed an update that came while a dialog was open or a field was in use.

The new instructions cost about 280 tokens more in each reply.

## 0.4.2

- New: with a preset made of `[[tags]]`, such as the SillyTavern file "Radiance Within V1.0 Alpha", Radiance Within says why it is off
  and which button gets you a preset that works.
- Better: on a phone, the whole workspace could go blank for a moment when you flipped a switch. It is now rare: it can still
  happen at the first flip after a pause.
- Fixed: the star at the top left flashed dark under the pointer, and on a phone whenever the menu opened. Golden buttons no longer
  dim at all there.

## 0.4.1

- Fixed: golden buttons in the workspace flashed dark when the pointer came to them.

## 0.4.0

Moved to Radiance Within 0.6.6, with 0.6.5 in it. All of its changes are in `upstream/CHANGELOG.md`.

- **Join two entries that are one person or one group** with "Join with…": on a person in Bonds, on a member of the Family Tree and in
  the editor of an audience in Fame & Infamy. You see what comes out before anything changes. A join cannot be undone.
- **Writing Check: your own list of tired phrases,** up to 40. The next replies are told to avoid one that came back.
- **NPC Relationships:** "Your character does not know after all" makes a couple or a single moment a secret again, and you can write
  since when two people are together.
- **Notebook:** you can correct the clues planted for a truth.
- **Every system reads many more ways of wording a report,** so fewer lines are lost or misread. The instructions to the AI grew by
  about 40 tokens in all.

## 0.3.0

Moved to Radiance Within 0.6.4. All of its changes are in `upstream/CHANGELOG.md`.

- **Continue in a new chat.** When a chat has become long, press ••• in the workspace and choose it. A new chat with the same character
  opens with the last replies and everything tracked. The old chat stays as it is. Not in groups.
- **Abilities:** everyone who sees an ability used now knows of it, and you can edit when one was last used.
- **Beside Megumin Suite:** the World State window warns when it is switched on too, and its cards under replies are hidden while a
  Radiance Within preset is in use. Choices stay.
- Fixed: after the server's clock was put back, a changed setting could be refused.

## 0.2.0

Moved to Radiance Within 0.6.3. What is new there is in `upstream/CHANGELOG.md`: Standing and trackers of your own in Bonds,
Character State in the World State window by choice, dialogue colors in it, people met in passing, neutral story language and
much more.

- Three presets: Radiant Rays V3.4 is new. The Preset page offers all of them, each with "Use this preset".
- The Character State bar of the last reply closes when the first words of the next one appear, as in the original.
- World State keeps still during a reply only with "Open in the Background" on, as in the original.
- Restoring an edited preset restores the one in use, and the page follows a preset that is changed elsewhere.
- A preset that did not take effect is called bound only when it is.
- Tested in groups, with two accounts on one server, and in Firefox and WebKit.

**After updating:** an admin allows the new permission `regex_scripts` once. If you added a preset with an earlier version, press
"Use this preset" once: it moves a card's post-history instructions to their right place.

Fixed, against the first version:

- **Hidden text.** What is hidden on the page stays hidden when the extension is updated or switched off. A regex script keeps hidden
  blocks out of Lumiverse's long-term memory; for older chats see "How it treats your chats" in the README.
- **Switching chats.** The old story is gone at once, so an edit can no longer land in the wrong chat. A chat is loaded once, not two or
  three times.
- **Saving.** What you change while the connection is down is kept and sent afterwards. A workspace opened again shows your latest save.
  A save that is refused is told, also after the workspace is closed. Of two devices that change a setting, the newer choice wins.
- **Chats that were never saved** keep their settings while open, and take the newest ones when they or their workspace are opened.
- **Prompt.** Macros in your own blocks are filled. A card's post-history instructions stand right after the chat. No more false warnings
  about missing sections with "Use system prompt" off, or when a profile switches Dialogue Colors off.
- **An open page** goes on after the extension restarts, and follows preset bindings, connections and the theme by itself.
- Update receipts are no longer missing after a restart or in branches, and a requested update shows in the open workspace.

## 0.1.0

First version of the Lumiverse port, made from Radiance Within 0.4.2.

- The trackers, World State window, dock, Character State bar and workspace, as a Lumiverse extension.
- Both Radiance Within presets, converted to Lumiverse presets.
- Saved replies are never changed. Hidden tracker blocks stay out of the prompt's history, for Impersonate too, and out of
  the lorebook scan.
- A save the server cannot write is shown as failed and tried again until it works.
- Long chats and large workspaces cross slow connections in parts.
- Not included: Dev mode's imported engines, the Live frame, Megumin Suite [[tag]] presets, and moving stories from
  SillyTavern.
