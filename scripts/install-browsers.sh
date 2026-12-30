#!/usr/bin/env bash
# For workflows only: gets the two test browsers and what they need. It usually takes under a minute.
# On Day 2 a download hung for over five minutes, so each try has a limit, and there are three.
# On Day 12 Ubuntu's server was so slow that all three ran out. So the packages are kept in a folder that the workflow
# saves for the next run, and a second try goes on where the first one stopped.
set -u
packages="$HOME/.cache/apt-packages"
mkdir -p "$packages/partial"
sudo tee /etc/apt/apt.conf.d/99-keep-packages >/dev/null <<EOF
Dir::Cache::Archives "$packages/";
APT::Keep-Downloaded-Packages "true";
Binary::apt-get::APT::Keep-Downloaded-Packages "true";
EOF
# The packages have to belong to us in the end, or the workflow can't save them
trap 'sudo chown -R "$(id -u):$(id -g)" "$packages"; sudo rm -rf "$packages/lock" "$packages/partial"' EXIT
for try in 1 2 3; do
  timeout -k 10 180 npx playwright install --with-deps webkit chromium && exit 0
  echo "try $try didn't finish"
  sudo pkill -9 apt-get
  sudo dpkg --configure -a
done
exit 1
