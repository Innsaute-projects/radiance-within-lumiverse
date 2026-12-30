# Trying the trackers by hand

A Lumiverse of its own on this computer, with this checkout's extension, its preset, and a model named "Echo" that repeats what you
write. Nothing here costs tokens or touches your own Lumiverse.

```sh
scripts/setup.sh        # once
scripts/try.sh          # start; prints the address of the chat
scripts/try.sh new      # the same, with a fresh chat
scripts/try.sh down     # stop; the chats stay
scripts/try.sh reset    # stop and delete the chats
```

Sign in with `labowner` / `radiance`. The password is no secret, and anybody can read it here: do not share this lab with others, over Tailscale or otherwise, before you change it.
After a change in `src/`, run `scripts/bun.sh run build` and `scripts/try.sh` again. Ports: 7880 and 7881 (`LAB_PORT`, `LAB_FAKE_PORT`).

## Commands

Write them anywhere in a message, also several at once: `I fall. !wound2 !thoughts`.

| Write | You see | In a story it comes when |
|---|---|---|
| `!wound1` | Body State notice, calm heart | a wound is worth knowing of: a deep cut, a dislocated shoulder |
| `!wound2` | Body State notice, racing heart | a bone breaks, poison, an infection, heavy blood loss. |
| `!wound3` | Body State notice, stumbling heart | a wound can kill you. |
| `!heal` | no notice: every wound is healed | |
| `!rival` | somebody asks to be your rival, with Accept and Deny | somebody sets out to be your rival. Stays until you answer |
| `!infamy` | the red notice | you reach a bad title, or bad deeds and rumors get around |
| `!fame` | the green notice | the same for good ones |
| `!bounty` | the red notice, which only hints at it | somebody puts a price on your head |
| `!quest` `!questdone` `!questfail` | the parchment | a quest is accepted, completed or failed. One only offered shows nothing |
| `!up` `!down` | the Standing notice | somebody's Standing reaches another title. Points alone show nothing |
| `!thoughts` | the Character State bar, with thoughts and Bonds | with every reply. Thoughts are off in a new chat of your own: Blocks page, Character thoughts |
| `!world` `!items` `!ability` | no notice: the World State window and the workspace change | the story tells of it |
| `!all` | every kind of notice in one reply, and the bar | |
| `!start` | sets the scene; `try.sh` has done it | |
| `!help` | this list, in the chat | |

- Names, places and wounds change from one use to the next. Each wound command heals the other wounds first, so that the notice is about the new one.
- A wound is told of once. While it bleeds, the replies after it take some blood off: until `!heal`, for five replies that say nothing of the wound, and never below 30%.
- Only the newest heart beats, until its wound is looked after (`!heal`). A notice comes in with movement only under a fresh reply.

## Your own blocks

Anything without a command comes back as you wrote it, hidden blocks too:

```
I fall. <!--
<Body_Update>
Head: critical | bleeding | a cracked skull
</Body_Update>
-->
```

The lines each tracker reads are in `echo.ts`, one for every command, and more of them in `tests/inchat/story.ts`.
