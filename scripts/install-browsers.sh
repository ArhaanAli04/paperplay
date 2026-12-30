#!/usr/bin/env bash
# For workflows only: gets the two test browsers and what they need. It usually takes under a minute.
# On Day 2 a download hung for over five minutes, so each try has a limit, and there are three.
set -u
for try in 1 2 3; do
  timeout -k 10 150 npx playwright install --with-deps webkit chromium && exit 0
  echo "try $try didn't finish"
  sudo pkill -9 apt-get
  sudo dpkg --configure -a
done
exit 1
