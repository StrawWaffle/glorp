# Battery results

Per device and scenario, over the steady steps (the second of each visit) that
passed the playback check. Warm %/h: the first steps of the visits, start-up included.
%/h: battery percent per hour (1 % over the step's length). mW: the tablet's
measured mean draw. Chat: messages per minute in destiny.gg chat during the steps.
A device's steps in another orientation (from each step's screenshot) get a table
of their own: the apps lay out differently, so they aren't the same test.

## beam

| scenario | steps | median %/h | spread (IQR) | median mW | chat/min | warm %/h |
|---|---|---|---|---|---|---|
| base | 3 | 5.68 | - | - | 80 | 6.82 |
| chrome-big-rumble | 4 | 10.07 | 9.40-10.80 | - | 74 | 10.48 |
| chrome-big-twitch | 4 | 11.07 | 10.49-11.63 | - | 60 | 11.62 |
| chrome-rumble | 4 | 10.29 | 9.72-10.52 | - | 64 | 11.00 |
| chrome-twitch | 4 | 9.96 | 9.67-11.26 | - | 51 | 10.47 |
| glorp-rumble | 4 | 10.77 | 10.47-11.41 | - | 56 | 11.64 |
| glorp-small-rumble | 4 | 11.01 | 10.33-11.04 | - | 50 | 11.64 |
| glorp-small-twitch | 4 | 11.09 | 9.85-12.16 | - | 52 | 11.58 |
| glorp-twitch | 4 | 10.41 | 9.75-10.91 | - | 63 | 10.03 |

Left out (playback check failed): 2 steps: S002-20261222-1611 step 14 base, S002-20261222-1611 step 15 base

## tablet

| scenario | steps | median %/h | spread (IQR) | median mW | chat/min | warm %/h |
|---|---|---|---|---|---|---|
| base | 4 | 12.36 | 9.75-13.07 | 2091 | 52 | 11.64 |
| chrome-big-rumble | 4 | 17.92 | 16.59-19.81 | 3164 | 36 | 17.65 |
| chrome-big-twitch | 4 | 17.96 | 16.67-22.01 | 3225 | 44 | 19.07 |
| chrome-rumble | 4 | 16.59 | 16.59-18.66 | 3403 | 36 | 20.69 |
| chrome-twitch | 4 | 18.16 | 14.05-19.33 | 3163 | 49 | 17.56 |
| glorp-rumble | 4 | 14.63 | 13.44-16.27 | 2651 | 92 | 14.48 |
| glorp-small-rumble | 4 | 13.81 | 13.01-16.14 | 2619 | 60 | 16.59 |
| glorp-small-twitch | 4 | 14.86 | 13.04-16.67 | 2737 | 68 | 16.52 |
| glorp-twitch | 4 | 15.80 | 14.71-17.09 | 2769 | 44 | 16.40 |
