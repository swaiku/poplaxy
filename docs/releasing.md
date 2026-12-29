# Releasing

1. On GitHub, **Actions → Prepare release → Run workflow**, and pick `patch`, `minor` or `major`.
2. It opens a `🔖 Release vX.Y.Z` pull request, with the version and the changelog. Press **Approve workflows to run** at the bottom of it: GitHub [holds the checks](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs) of a pull request opened by a workflow until then, and these build every package. Edit `CHANGELOG.md` on that branch if a line needs it: its section becomes the notes of the release, which the app shows to those who have an older version, without the last three groups (dependencies, documentation, under the hood). A few words of your own, in English, can go before the first group. Software centers show the notes of `linux/ch.jrmy.poplaxy.metainfo.xml`, made from the same section: edit them too.
3. Try the packages, attached to the CI run. The APK is only signed with the release key in step 4.
4. Merge it. The packages are built again, signed, then published together with the tag. If one fails, nothing is published: run the workflow again, or merge a fix: every push to `main` tries again until the version has its tag. The Flatpak repository goes online last, on GitHub Pages: if only that job fails, or the Homebrew one, run it again alone.

The version is only written in `package.json`. Android, the Flatpak and the About screen read it from there.

## Once, before the first release

### Signing key

Android only updates an app signed with the same key. **If it is lost, nobody can update Poplaxy without uninstalling it.** Keep a copy, with its password, outside of GitHub and of this computer.

```sh
keytool -genkeypair -v -keystore poplaxy.jks -storetype PKCS12 -alias poplaxy -keyalg RSA -keysize 4096 -validity 10000
gh secret set ANDROID_KEYSTORE_BASE64 --body "$(base64 -w0 poplaxy.jks)"
gh secret set ANDROID_KEYSTORE_PASSWORD
gh secret set ANDROID_KEY_ALIAS --body poplaxy
```

### Flatpak key and repository

Flatpak only takes updates signed with the key it got at the installation. **If it is lost, everyone has to install the Flatpak again.** Keep a copy in the same place as the other one.

```sh
gpg --batch --passphrase '' --quick-gen-key 'Poplaxy Flatpak' rsa4096 sign never
gpg --armor --export-secret-keys 'Poplaxy Flatpak' > poplaxy-flatpak.asc
gh secret set FLATPAK_GPG_KEY < poplaxy-flatpak.asc
# Turns GitHub Pages on, and only lets main publish there.
gh api -X POST repos/swaiku/poplaxy/pages -f build_type=workflow
gh api -X PUT repos/swaiku/poplaxy/environments/github-pages -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST repos/swaiku/poplaxy/environments/github-pages/deployment-branch-policies -f name=main
```

The AppImage needs no key: it holds the address of the latest release, where its `.zsync` file tells what changed.

### Homebrew

`brew install` reads its recipe in [swaiku/homebrew-tap](https://github.com/swaiku/homebrew-tap). A release updates it with a key that can only write there.

```sh
ssh-keygen -t ed25519 -N '' -C poplaxy-release -f homebrew-tap
gh repo deploy-key add homebrew-tap.pub -R swaiku/homebrew-tap --allow-write --title poplaxy-release
gh secret set HOMEBREW_TAP_KEY < homebrew-tap
rm homebrew-tap homebrew-tap.pub # if it is lost, make another one
```

### Settings of the repository

- **General**: default branch `main`; allow merge commits, squash and auto-merge; delete head branches.
- **Actions → General**: allow GitHub Actions to create pull requests.
- **Code security**: private vulnerability reporting, Dependabot alerts, secret scanning with push protection.
- **Rules**, for `main`: no deletion, no force push, a pull request, and the `Web`, `Linux` and `Android TV` checks.

## What is bundled

The Flatpak and the AppImage hold GPL and LGPL libraries (mpv, FFmpeg, GTK, WebKitGTK…). Their licenses are in `share/licenses`. Their source code is that of the versions pinned in `linux/ch.jrmy.poplaxy.yml`, and of the [Arch Linux packages](https://archive.archlinux.org) of the day of the build for the AppImage, except Mesa, which comes from [archlinux-pkgs-debloated](https://github.com/pkgforge-dev/archlinux-pkgs-debloated).

## Flathub

Not published there: Flathub does not accept manifests written with the help of an AI, and this one was.
