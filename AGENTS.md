# Rotor League

Use [INSTALL.md](INSTALL.md) for a fresh machine or an office LAN session. The root README documents flight, match rules and validation.

## Repository workflow

Paul's Linode repository is the authoritative working history. GitHub is the sharing mirror. Keep both master branches aligned when publishing completed work.

- The `linode` remote is `root@linode:/srv/git/rotor-league.git`. Paul's SSH alias and trusted host configuration are machine specific.
- The `origin` remote is `https://github.com/paulnurkkala/rotorleague.git`.
- Check the current branch, local edits and remote tips. Preserve work on other machines. Use fast-forward updates and avoid force pushes.
- Run `npm test` before publishing code. Push master to Linode first with `git push -u linode master`, then mirror the same commit with `git push origin master`. Verify both remote tips. Keep master tracking Linode on Paul's development machines.
- Installation and playtesting need no push. Leave repository visibility and access settings unchanged unless Paul requests a change.
- Keep local builds, compiler downloads, upstream checkouts, bundles and exported screenshots out of code commits.
