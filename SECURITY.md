# Security

Please do not open a public issue for a vulnerability. [Report it privately](https://github.com/swaiku/poplaxy/security/advisories/new), with the version, the platform and the steps to reproduce it. This is a personal project: expect an answer within a week or two.

Only the latest release gets fixes.

## What to look at first

Addons are not trusted. Nothing they send may:

- open a local file, or a protocol other than http and https, in a player;
- reach the bridge between the page and the native app (`window.linux`, `window.android`);
- start anything on Android other than what an app offers to web pages;
- run as code in the interface.

The phone settings server (`PhoneServer.kt`) must only answer with the code shown on the TV.

The server that lets phones play on a TV (`CastReceiver.kt`) must not play anything for a phone that was not accepted on the TV, nor give the player a command or a value that `src/lib/player/cast.ts` does not know.
