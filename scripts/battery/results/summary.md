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
| base | 4 | 5.33 | 4.90-6.18 | - | 71 | 6.05 |
| chrome-chat | 6 | 7.60 | 6.45-8.50 | - | 25 | 7.96 |
| chrome-kick | 6 | 10.68 | 9.67-11.36 | - | 38 | 10.88 |
| chrome-rumble | 4 | 9.30 | 8.40-9.98 | - | 51 | 9.82 |
| chrome-twitch | 6 | 9.92 | 9.42-11.29 | - | 48 | 10.90 |
| chrome-yt | 4 | 9.70 | 7.80-10.40 | - | 44 | 10.15 |
| glorp-chat | 6 | 6.57 | 5.80-7.00 | - | 32 | 6.56 |
| glorp-kick | 6 | 10.65 | 9.93-11.31 | - | 35 | 10.67 |
| glorp-rumble | 6 | 10.83 | 10.24-11.47 | - | 57 | 11.18 |
| glorp-twitch | 6 | 11.00 | 9.95-12.38 | - | 37 | 11.19 |
| glorp-yt | 6 | 11.17 | 9.91-11.77 | - | 23 | 11.16 |

Left out (playback check failed): 6 steps: S002-20261221-0827 step 8 chrome-yt, S002-20261221-0827 step 9 chrome-yt, S003-20261221-1458 step 6 chrome-rumble, S003-20261221-1458 step 7 chrome-rumble, S003-20261221-1458 step 14 chrome-yt, S003-20261221-1458 step 15 chrome-yt

## beam, portrait

| scenario | steps | median %/h | spread (IQR) | median mW | chat/min | warm %/h |
|---|---|---|---|---|---|---|
| base | 3 | 5.17 | - | - | 83 | 5.73 |
| chrome-chat | 1 | 9.70 | - | - | 114 | 10.11 |
| chrome-kick | 1 | 11.15 | - | - | 50 | 11.73 |
| chrome-rumble | 1 | 9.73 | - | - | 27 | 9.33 |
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
| base | 7 | 9.97 | 9.92-11.92 | 2021 | 59 | 12.04 |
| chrome-chat | 7 | 14.88 | 13.28-14.88 | 2619 | 64 | 15.00 |
| chrome-kick | 7 | 17.06 | 16.90-19.89 | 3062 | 59 | 17.14 |
| chrome-rumble | 7 | 16.98 | 16.90-19.67 | 3229 | 40 | 17.23 |
| chrome-twitch | 7 | 16.90 | 16.90-17.06 | 3118 | 42 | 17.23 |
| chrome-yt | 7 | 16.98 | 14.81-17.06 | 3070 | 54 | 17.23 |
| glorp-chat | 7 | 13.23 | 11.92-13.28 | 2266 | 50 | 13.33 |
| glorp-kick | 7 | 14.94 | 13.28-17.06 | 2759 | 58 | 13.38 |
| glorp-rumble | 7 | 14.88 | 13.28-14.88 | 2529 | 55 | 15.13 |
| glorp-twitch | 7 | 14.88 | 14.88-14.94 | 2749 | 86 | 15.13 |
| glorp-yt | 7 | 14.94 | 14.88-16.98 | 2632 | 50 | - |

Left out (playback check failed): 7 steps: S001-20261221-0432 step 10 glorp-yt, S002-20261221-0827 step 12 glorp-yt, S003-20261221-1458 step 6 glorp-yt, S004-20261221-1748 step 16 glorp-yt, S005-20261221-2152 step 2 glorp-yt, S006-20261222-0320 step 20 glorp-yt, S007-20261222-0720 step 20 glorp-yt
