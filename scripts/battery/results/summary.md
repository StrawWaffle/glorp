# Battery results

Per device and scenario, over the steady steps (the second of each visit) that
passed the playback check. Warm %/h: the first steps of the visits, start-up included.
%/h: battery percent per hour (1 % over the step's length). mW: the tablet's
measured mean draw. Chat: messages per minute in destiny.gg chat during the steps.
A device's steps in another orientation (from each step's screenshot) get a table
of their own: the apps lay out differently, so they aren't the same test.

## beam, landscape

| scenario | steps | median %/h | spread (IQR) | median mW | chat/min | warm %/h |
|---|---|---|---|---|---|---|
| base | 3 | 5.08 | - | - | 57 | 5.88 |
| chrome-chat | 4 | 8.11 | 6.17-9.02 | - | 42 | 8.13 |
| chrome-kick | 4 | 10.68 | 8.74-11.66 | - | 37 | 10.63 |
| chrome-rumble | 3 | 8.93 | - | - | 70 | 8.96 |
| chrome-twitch | 4 | 9.70 | 8.85-11.22 | - | 48 | 10.90 |
| chrome-yt | 2 | 8.89 | - | - | 45 | 9.05 |
| glorp-chat | 4 | 6.32 | 5.65-7.46 | - | 32 | 6.15 |
| glorp-kick | 4 | 10.40 | 9.51-11.52 | - | 35 | 10.67 |
| glorp-rumble | 4 | 10.82 | 9.60-11.13 | - | 59 | 11.18 |
| glorp-twitch | 4 | 11.00 | 9.51-12.23 | - | 37 | 11.17 |
| glorp-yt | 4 | 10.90 | 9.50-11.75 | - | 23 | 10.71 |

Left out (playback check failed): 6 steps: S002-20261221-0827 step 8 chrome-yt, S002-20261221-0827 step 9 chrome-yt, S003-20261221-1458 step 6 chrome-rumble, S003-20261221-1458 step 7 chrome-rumble, S003-20261221-1458 step 14 chrome-yt, S003-20261221-1458 step 15 chrome-yt

## beam, portrait

| scenario | steps | median %/h | spread (IQR) | median mW | chat/min | warm %/h |
|---|---|---|---|---|---|---|
| base | 2 | 5.05 | - | - | 85 | 6.25 |
| chrome-chat | 1 | 9.70 | - | - | 114 | 10.11 |
| chrome-kick | 1 | 11.15 | - | - | 50 | 11.73 |
| chrome-twitch | 1 | 11.15 | - | - | 180 | 11.15 |
| glorp-chat | 1 | 7.71 | - | - | 101 | 7.98 |
| glorp-kick | 1 | 12.41 | - | - | 97 | 11.77 |
| glorp-rumble | 1 | 10.14 | - | - | 139 | 10.65 |
| glorp-twitch | 1 | 10.20 | - | - | 51 | 10.65 |
| glorp-yt | 1 | 10.17 | - | - | 73 | 10.59 |

Left out (playback check failed): 4 steps: S005-20261221-2152 step 10 chrome-rumble, S005-20261221-2152 step 11 chrome-rumble, S005-20261221-2152 step 18 chrome-yt, S005-20261221-2152 step 19 chrome-yt

## tablet

| scenario | steps | median %/h | spread (IQR) | median mW | chat/min | warm %/h |
|---|---|---|---|---|---|---|
| base | 5 | 9.95 | 9.55-11.38 | 1962 | 59 | 12.04 |
| chrome-chat | 5 | 14.88 | 12.05-14.88 | 2588 | 68 | 15.06 |
| chrome-kick | 5 | 16.98 | 15.04-19.84 | 3102 | 59 | 17.14 |
| chrome-rumble | 5 | 16.98 | 15.98-19.67 | 3086 | 40 | 15.13 |
| chrome-twitch | 5 | 17.06 | 14.39-18.42 | 3121 | 70 | 17.14 |
| chrome-yt | 5 | 14.94 | 14.02-17.02 | 2895 | 54 | 17.14 |
| glorp-chat | 5 | 11.96 | 10.93-14.09 | 2302 | 50 | 10.94 |
| glorp-kick | 5 | 14.88 | 13.26-16.04 | 2759 | 58 | 13.38 |
| glorp-rumble | 5 | 14.88 | 12.88-15.93 | 2522 | 87 | 13.38 |
| glorp-twitch | 5 | 14.88 | 13.38-14.94 | 2749 | 86 | 15.00 |
| glorp-yt | 5 | 14.94 | 12.84-15.96 | 2609 | 50 | - |

Left out (playback check failed): 5 steps: S001-20261221-0432 step 10 glorp-yt, S002-20261221-0827 step 12 glorp-yt, S003-20261221-1458 step 6 glorp-yt, S004-20261221-1748 step 16 glorp-yt, S005-20261221-2152 step 2 glorp-yt
