{
  description = "Poplaxy: movie and series player for Linux, Android TV and the web";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs?ref=nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      self,
      nixpkgs,
      flake-utils,
    }:

    # The native shell needs GTK 4, WebKitGTK and mpv: Linux only.
    flake-utils.lib.eachSystem [ "x86_64-linux" "aarch64-linux" ] (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
          # The Android SDK is unfree, and Google asks to accept its license.
          config = {
            allowUnfreePredicate =
              pkg:
              let
                name = lib.getName pkg;
              in
              lib.hasPrefix "android" name
              || builtins.elem name [
                "platform-tools"
                "build-tools"
                "platforms"
                "cmdline-tools"
                "tools"
              ];
            android_sdk.accept_license = true;
          };
        };
        inherit (nixpkgs) lib;

        # What `bun run android` builds with: the platform of compileSdk in android/app/build.gradle.kts. No emulator.
        # Google only publishes the build tools for x86_64 Linux.
        androidBuildTools = "36.0.0"; # the default of the Android Gradle plugin 9.5
        android = pkgs.androidenv.composeAndroidPackages {
          platformVersions = [ "37.0" ];
          buildToolsVersions = [ androidBuildTools ];
          includeEmulator = false;
          includeSystemImages = false;
          includeNDK = false;
          includeCmake = false;
        };
        androidHome = "${android.androidsdk}/libexec/android-sdk";
        hasAndroid = system == "x86_64-linux";

        # The one version of the app is in package.json.
        packageJson = lib.importJSON ./package.json;
        version = packageJson.version;

        # The Bun of "packageManager" in package.json, which nixpkgs may not have yet.
        # When it changes, set both hashes to lib.fakeHash, build, and copy the ones Nix prints.
        bunVersion = lib.removePrefix "bun@" packageJson.packageManager;
        bun = pkgs.bun.overrideAttrs (old: {
          version = bunVersion;
          src =
            {
              x86_64-linux = pkgs.fetchurl {
                url = "https://github.com/oven-sh/bun/releases/download/bun-v${bunVersion}/bun-linux-x64-baseline.zip";
                hash = "sha256-leV+7L4V1FcLA1O60Onu4zZWyKTlM67oZ3ga2+LacB0=";
              };
              aarch64-linux = pkgs.fetchurl {
                url = "https://github.com/oven-sh/bun/releases/download/bun-v${bunVersion}/bun-linux-aarch64.zip";
                hash = "sha256-JPAjC8twdHz0iSAZeiK6TgV9Z2NjgaOnZLanf3Bi8Vk=";
              };
            }
            .${system};
        });

        # Everything the interface build reads: about.plugin.ts also opens linux/ and android/.
        webSrc = lib.fileset.toSource {
          root = ./.;
          fileset = lib.fileset.difference ./. (
            lib.fileset.unions [
              (lib.fileset.maybeMissing ./node_modules)
              (lib.fileset.maybeMissing ./dist)
              (lib.fileset.maybeMissing ./release)
              (lib.fileset.maybeMissing ./linux/target)
              (lib.fileset.maybeMissing ./linux/build-dir)
              (lib.fileset.maybeMissing ./linux/repo)
              (lib.fileset.maybeMissing ./android/build)
              (lib.fileset.maybeMissing ./android/app/build)
              (lib.fileset.maybeMissing ./android/.gradle)
              ./flake.nix
              (lib.fileset.maybeMissing ./flake.lock)
            ]
          );
        };

        # Bun downloads the packages, so this is a fixed-output derivation.
        # When bun.lock changes, set the hash to lib.fakeHash, build, and copy the one Nix prints.
        nodeModules = pkgs.stdenvNoCC.mkDerivation {
          pname = "poplaxy-node-modules";
          inherit version;
          src = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              ./package.json
              ./bun.lock
            ];
          };
          nativeBuildInputs = [ bun ];
          dontConfigure = true;
          buildPhase = ''
            runHook preBuild
            export HOME=$TMPDIR
            # --ignore-scripts: "prepare" installs the git hooks, there is no repository here.
            bun install --frozen-lockfile --ignore-scripts --no-progress
            runHook postBuild
          '';
          installPhase = ''
            runHook preInstall
            mkdir -p $out
            cp -R node_modules $out/
            runHook postInstall
          '';
          dontFixup = true;
          outputHashMode = "recursive";
          outputHashAlgo = "sha256";
          # Bun only installs the native binaries of the current processor.
          outputHash =
            {
              x86_64-linux = "sha256-wPtiVesnz+vJYeuYgvFthWtkkJHo1S7DjTXme2iH+w8=";
              aarch64-linux = lib.fakeHash;
            }
            .${system};
        };

        # The interface, dist/, shipped in every app.
        web = pkgs.stdenvNoCC.mkDerivation {
          pname = "poplaxy-web";
          inherit version;
          src = webSrc;
          nativeBuildInputs = [ bun ];
          dontConfigure = true;
          buildPhase = ''
            runHook preBuild
            export HOME=$TMPDIR
            cp -R ${nodeModules}/node_modules .
            chmod -R u+w node_modules
            patchShebangs node_modules
            # Bun from nixpkgs does not always link .bin/vite: call it by its path.
            bun --bun node_modules/vite/bin/vite.js build
            runHook postBuild
          '';
          installPhase = ''
            runHook preInstall
            cp -R dist $out
            runHook postInstall
          '';
        };

        poplaxy = pkgs.rustPlatform.buildRustPackage {
          pname = "poplaxy";
          inherit version;
          src = ./linux;
          cargoLock.lockFile = ./linux/Cargo.lock;

          nativeBuildInputs = with pkgs; [
            pkg-config
            wrapGAppsHook4
          ];

          buildInputs = with pkgs; [
            gtk4
            webkitgtk_6_0
            mpv-unwrapped
            wayland
            libGL
            glib-networking
            gst_all_1.gstreamer
            gst_all_1.gst-plugins-base
            gst_all_1.gst-plugins-good
          ];

          postInstall = ''
            mkdir -p $out/share/poplaxy
            cp -R ${web}/. $out/share/poplaxy
            install -Dm644 ch.jrmy.poplaxy.desktop -t $out/share/applications
            install -Dm644 icon.png $out/share/icons/hicolor/512x512/apps/ch.jrmy.poplaxy.png
            install -Dm644 ch.jrmy.poplaxy.metainfo.xml -t $out/share/metainfo
          '';

          preFixup = ''
            gappsWrapperArgs+=(
              --set-default POPLAXY_DIST "$out/share/poplaxy"
              # GTK's Vulkan renderer copies every mpv frame through the processor, as in the Flatpak.
              --set-default GSK_RENDERER gl
            )
          '';

          meta = {
            description = "A fast, modern movie and series player for Android TV, Linux and the web";
            homepage = "https://github.com/swaiku/poplaxy";
            license = lib.licenses.gpl3Plus;
            mainProgram = "poplaxy";
            platforms = lib.platforms.linux;
          };
        };
      in
      {
        packages = {
          default = poplaxy;
          inherit poplaxy web;
        };

        apps.default = flake-utils.lib.mkApp { drv = poplaxy; };

        devShells.default = pkgs.mkShell {
          inputsFrom = [ poplaxy ];

          packages =
            with pkgs;
            [
              bun
              nodejs # bun run check: the Svelte mapper of TypeScript starts `node`
              rustfmt
              clippy
              rust-analyzer
              shellcheck
              lefthook

              # bun run android: the JDK sets JAVA_HOME.
              jdk21
            ]
            ++ lib.optional hasAndroid android.androidsdk;

          shellHook = ''
            export POPLAXY_DIST="$PWD/dist"
            export GSK_RENDERER=gl
          ''
          + lib.optionalString hasAndroid ''
            export ANDROID_HOME="${androidHome}"
            export ANDROID_SDK_ROOT="$ANDROID_HOME"
            # Gradle's own aapt2 is built for other distributions, and does not start on NixOS.
            export GRADLE_OPTS="-Dorg.gradle.project.android.aapt2FromMavenOverride=$ANDROID_HOME/build-tools/${androidBuildTools}/aapt2"
          '';
        };
      }
    );
}
