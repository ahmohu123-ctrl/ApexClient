/* Apex Launcher UI layer.
   Every control is a real element with an id or data-route / data-action,
   so the launcher engine can be wired in later without touching the markup. */

(function () {
  "use strict";

  // One escaper for the whole file. The helpers below live in different scopes in
  // this file, and calling across them threw ReferenceErrors that the window
  // showed as a dead button, so the escaper is defined once on window.
  window.esc = window.esc || function (v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  var STRINGS = {
    en: {
      "nav.home": "HOME", "nav.versions": "VERSIONS", "nav.mods": "MODS", "nav.skins": "SKINS",
      "nav.download": "DOWNLOAD MODS", "nav.installed": "INSTALLED MODS", "nav.downloads": "DOWNLOADS IN PROGRESS",
      "nav.servers": "SERVERS", "v.servers.title": "SERVER BROWSER", "nav.settings": "SETTINGS",
      "nav.profiles": "PROFILES & OPTIMIZER",
      "v.profiles.kicker": "GAMEPLAY PROFILES & SHARING (PACK CODES)",
      "v.profiles.title": "GAME PROFILES & SHAREABLE CODES",
      "v.profiles.sub": "One setup per way you play, and a code to share it.",
      "v.profiles.active": "Active Profile",
      "v.profiles.share": "Share Modpack / Profile Code",
      "v.profiles.share_title": "Share your setup with friends!",
      "v.profiles.copy": "Copy code",
      "v.profiles.backups": "Backups",
      "v.profiles.check": "Mod Check",
      "v.profiles.check_btn": "Check this profile's mods",
      "v.profiles.checking": "Reading the jars...",
      "v.profiles.check_clean": "No clashes: {n} mods checked.",
      "v.profiles.check_count": "{n} things to fix.",
      "v.profiles.check_count_one": "1 thing to fix.",
      "v.profiles.check_failed": "The check could not read the profile.",
      "v.profiles.f_duplicate": "The same mod is in the folder twice: {id} ({files}). Keep one.",
      "v.profiles.f_wrong_mc": "{name} is built for Minecraft {wants}, and this profile is {minecraft}.",
      "v.profiles.f_fabric_api": "{mods} need Fabric API, and it is not in this profile.",
      "v.profiles.f_missing_dep": "{name} needs {needs}, and it is not in this profile.",
      "v.profiles.f_dep_version": "{name} needs {needs} {wants}, and this profile has {has}.",
      "v.profiles.f_conflict": "{name} says it conflicts with {other} ({otherFile}).",

      "v.profiles.backups_for": "For the game profile {name} ({version} {loader}).",
      "v.profiles.reason_manual": "Taken by hand",
      "v.profiles.reason_install": "Before installing {mod}",
      "v.profiles.reason_rollback": "Before a rollback",
      "v.profiles.files_one": "{n} file",
      "v.profiles.files_many": "{n} files",
      "v.profiles.backup_now": "Back up this profile now",
      "v.profiles.no_backups": "No backups yet. One is taken automatically before a mod install.",
      "v.profiles.restore": "Restore",
      "v.profiles.restoring": "Putting the profile back...",
      "v.profiles.restored": "Restored: {n} files, {m} removed, every file checked against the backup.",
      "v.profiles.restore_failed": "The rollback did not complete, so nothing was reported as restored.",
      "v.profiles.backing_up": "Taking a backup...",
      "v.profiles.backup_taken": "Backup taken: {n} files.",
      "v.profiles.backup_failed": "The backup did not complete.",

      "v.profiles.share_btn": "Share",
      "v.profiles.share_note": "Anyone with this code can set up the same mods, keys and HUD layout.",
      "v.profiles.import": "Import code",
      "v.profiles.import_ph": "APEX-XXXX-XXXX-XXXX",
      "v.profiles.optimizer": "Memory & Java Optimizer",
      "v.profiles.total_ram": "TOTAL SYSTEM RAM",
      "v.profiles.z_rec": "RECOMMENDED 4-6 GB",
      "v.profiles.z_caution": "CAUTION >8 GB",
      "v.profiles.z_bad": "INSUFFICIENT <2 GB",
      "v.profiles.toggles": "Toggle Options",
      "v.profiles.opt_g1gc": "JVM Garbage Collection Optimization (G1GC)",
      "v.profiles.opt_precompile": "Pre-compile Shaders & Chunks",
      "v.profiles.opt_ram": "Auto-Free Background RAM on game launch",
      "v.profiles.opt_chunks": "Multi-Threaded Chunk Loading",
      "k.pf_active": "(Active)",
      "k.pf_pvp": "PvP & Speed Run",
      "k.pf_pvp_sub": "Low render distance, particles off, minimal HUD",
      "k.pf_survival": "Survival & Shaders",
      "k.pf_survival_sub": "High render distance, Iris shaders, full HUD",
      "k.pf_minigames": "Minigames / SkyWars",
      "k.pf_minigames_sub": "Custom keystrokes and ping tracker, default graphics",

      "v.profiles.save_launch": "SAVE & LAUNCH GAME",
      "k.pf_ram_ok": "Optimal allocation - {gb} allocated.",
      "k.pf_ram_low": "Too little - the game will stutter and may not start.", "k.pf_ram_fit": "Set it to what this machine can give",
      "k.pf_ram_high": "More than this rarely helps and can slow the rest of the machine.",
      "k.pf_ram_over_machine": "This machine has {total}. This profile asks for more.",
      "k.pf_copied": "Code copied.",
      "k.pf_copy_failed": "Could not copy - select the code and copy it.",
      "k.pf_share_copied": "Sharing is not available here, so the code was copied instead.",
      "k.pf_share_unavailable": "Sharing is not available on this machine.",
      "k.pf_import_bad": "That is not a pack code - it starts with APEX-.",
      "k.pf_import_damaged": "That code is damaged - part of it is missing or wrong.",
      "k.pf_import_schema": "That code was made by a different version of this launcher (schema {v}).",
      "k.pf_import_incomplete": "That code does not say which version or loader it is for.",
      "v.crash.kicker": "THE GAME DID NOT START",
      "v.crash.evidence": "FROM THE GAME'S OWN LOG",
      "v.crash.close": "Close",
      "k.crash_no_lines": "The log held no lines that name a cause.",
      "k.crash_files": "Report: {f}",
      "k.crash_no_file": "No crash report was written; the lines above are from the game log.",
      "k.crash_memory_done": "Memory raised from {was} to {now}. Start the game again to use it.",
      "k.crash_fix_done": "Done.",
      "k.crash_fix_failed": "The fix did not work.",
      "k.crash_fix_unavailable": "This build cannot apply that fix.",
      "k.crash_k_mod": "A mod could not be loaded",
      "k.crash_k_memory": "The game ran out of memory",
      "k.crash_k_java": "This Java is too old for this Minecraft",
      "k.crash_k_mod_throw": "A mod threw where the game broke",
      "k.crash_k_unknown": "The reason is not certain from this report",
      "k.crash_fix_disable": "Disable {mod}",
      "k.crash_fix_memory": "Give the game more memory",
      "k.crash_fix_java": "Use the newer Java found on this machine",
      "k.pf_what": "<b>{mcv}</b> · {ld} · <b>{ram}</b> · {opts} · <b>{n}</b> mod(s)",
      "k.pf_what_none": "no optimizer toggles",
      "k.pf_t_g1gc": "G1GC",
      "k.pf_t_precompile": "pre-compile",
      "k.pf_t_ram": "auto-free RAM",
      "k.pf_t_chunks": "multi-threaded chunks",
      "k.pf_import_name": "Imported profile",
      "k.pf_import_summary": "{n} mod(s), {mcv} {ld}",
      "k.pf_import_unknown": "No profile on this machine matches that code.",
      "k.pf_import_ok": "Imported. {n} mod(s) for {mcv} {ld} - nothing has been installed yet.",
      "k.pf_import_suffix": "(imported)",

      "news.title": "WHAT'S NEW",
      "news.body": "Update artwork for the latest version, 26.4.1",
      "news.slide2": "Mod library: search, filters and real download counts",
      "news.slide3": "Patch notes for 26.4.1 and the fixes in this build",
      "news.third": "Patch Notes", "news.third.body": "Patch notes and known issues",
      "account.online": "Online", "versions.label": "VERSIONS", "k.version_one": "VERSION", "status.ready": "Ready to play",
      "play": "PLAY",
      "mods.installApex": "Install APEX Menu", "mods.addJar": "Add Mod (.jar)",
      "mods.all": "All", "mods.enabled": "Enabled", "mods.disabled": "Disabled",
      "v.downloads.title": "DOWNLOADS & UPDATES", "v.downloads.sub": "Manage game versions, assets, and downloads",
      "v.downloads.install_new": "Install New Version", "v.downloads.clear": "Clear Finished",
      "v.downloads.search": "Search downloads...",
      "dl.all": "All", "dl.downloading": "Downloading", "dl.done": "Completed", "dl.cancel": "CANCEL",
      "dl.empty": "Nothing is downloading right now. Files arrive when you press PLAY or install a mod.",
      "v.skins.signin_title": "Skins need Microsoft sign-in",
      "v.skins.signin_note": "Your skin and capes belong to your Minecraft account. Sign in with Microsoft and the game will use them; nothing to set up here.",
      "v.skins.signin_btn": "Sign in",
      "v.servers.search": "Search servers",
      "v.servers.join": "Join",
      "v.servers.remove": "Remove",
      "v.servers.saved_one": "1 server saved on this PC.",
      "v.servers.saved_many": "{n} servers saved on this PC.",
      "v.servers.join_unreachable": "The server did not answer, so joining cannot work.",
      "v.servers.checking": "checking...",
      "v.servers.players": "{online}/{max} online",
      "v.servers.answered": "answered",
      "v.servers.unreachable": "could not reach the server",
      "v.servers.empty": "No servers saved yet. Add one with its address (for example mc.hypixel.net).",
      "dialog.profile.title": "New profile",
      "dialog.profile.note": "A profile has its own mods, config and saves. Nothing is shared with other profiles.",
      "dialog.profile.name": "Name", "dialog.profile.loader": "Loader",
      "dialog.profile.vanilla": "Vanilla (no mods)", "dialog.profile.create": "Create profile",
      "dialog.server.title": "Add a server",
      "dialog.server.note": "Saved on this PC. Join launches the game and connects straight to it.",
      "dialog.server.save": "Save server",
      "dialog.mod.title": "Create a mod project",
      "dialog.mod.note": "Makes a real project folder with a loader manifest, and lists it under Installed Mods.",
      "dialog.mod.create": "Create project",
      "k.profiles": "Profiles", "k.versions_word": "Versions",
      "k.search_mods_short": "Search mods...", "k.no_mods_for_version": "No mods installed for {v} yet. Install one from Download Mods.",
      "k.mods_word": "MODS", "k.mods_manager": "MODS MANAGER / LIBRARY", "k.desktop_only": "desktop app only", "k.no_mods_yet": "No mods installed for this profile yet.", "k.search_hint": "Type in the search box to find mods on Modrinth.",
      "k.auto_java": "Auto - this version's Java", "k.open_browser": "Open the browser",
      "k.ms_waiting": "Waiting for you to finish in the browser...",
      "k.checking_pc": "Checking what is on this PC...",
      "k.install_new_version": "Install New Version",

      "perf.label": "Performance mods", "perf.install": "Install missing", "k.pick_profile_first": "pick a profile first", "k.status_ready_mods": "Ready to play ({on} of {n} mods loaded)", "k.mods_folder_unreadable": "could not read the mods folder", "k.install_failed": "The install did not finish. Try again.", "k.toggle_failed": "That mod could not be switched.", "k.multi_copy": "{n} copies of this mod are in the folder: {v}", "k.disable_older": "Disable the older copy", "k.older_disabled": "The older copy is off. The newest one is still on.", "k.java_unusable": "That file is not a usable Java.", "k.detected": "Detected", "k.java_reset": "Java detection reset.",
      "opt.run": "Optimize", "upd.all": "Update all mods",
      "prof.export": "Export profile", "prof.import": "Import profile",
      "k.versions_match": "versions match",
      "k.versions_from_mojang": "versions straight from Mojang.",
      "k.versions_showing": "Showing",
      "k.versions_all": "Showing {n} versions straight from Mojang.",
      "k.versions_filtered": "{shown}/{total} versions match \"{q}\"",
      "k.ms_read_failed": "Could not read the sign-in configuration. Offline play works.",
      "k.ms_howto": "Microsoft sign-in needs your own app id: press Set client id and paste the Application (client) id of an Azure app you own (portal.azure.com -> App registrations -> your app), allow public client flows, then sign in from the account panel. Offline play works now.",
      "k.ms_configured_tail": ". Sign in from the account panel.",
      "k.ms_configured": "Configured - Azure client id ",
      "k.ms_configured_full": "Configured - Azure client id {id}. Sign in from the account panel.",
      "k.java_word": "Java",
      "k.using": "Using",
      "k.java_needs_desktop": "Java detection needs the desktop app.",
      "k.search_versions": "Search versions",
      "k.end_of_results": "End of results",
      "k.loading_more": "Loading more…",
      "k.downloads_word": "Downloads",
      "k.checking": "Checking...",
      "k.java_check_failed": "Could not check for Java.",
      "k.try_again": "Try again",
      "k.modrinth_down": "Could not reach Modrinth.",
      "k.import_jar": "Import Mod File (.jar)",
      "k.label_sort": "Sort:",
      "k.label_loader": "Mod Loader:",
      "k.label_minecraft": "Minecraft:",
      "k.sort_updated": "Recently Updated",
      "k.sort_newest": "Newest",
      "k.sort_follows": "Follows",
      "k.sort_relevance": "Relevance",
      "k.sort_downloads": "Most Downloaded",
      "k.snapshot": "Snapshot",
      "k.release": "Release",
      "k.update_available": "UPDATE AVAILABLE",
      "k.disabled": "DISABLED",
      "k.enabled": "ENABLED", "k.disabled": "DISABLED",
      "k.mods_manager": "MODS MANAGER / LIBRARY",
      "k.no_java_note": "No Java found on this PC. PLAY will download the Java runtime this version needs (Java 25 for 26.x) the first time.",
      "k.ms_needs_desktop_offline": "Microsoft sign-in needs the desktop app. Offline play works.",
      "k.ms_needs_desktop": "Microsoft sign-in needs the desktop app.",
      "v.versions.sub": "Every version Mojang publishes, ready to install.",
      "v.versions.kicker": "VERSIONS",
      "v.skins.sub": "Your skin and capes, straight from your account.",
      "v.skins.kicker": "SKINS",
      "v.settings.version": "Version",
      "v.settings.updates.note": "On start, and every 10 minutes.",
      "v.settings.restart": "Restart Apex Client", "v.settings.restart.note": "Closes this window and opens it again.", "v.settings.restart.button": "Restart now",
      "k.game_unrecorded": "Minecraft is running, but the launcher could not write down that it is. If you restart the launcher now it will not know about this game.",
      "k.closed_early": "Minecraft closed right after it started", "k.exit_code": " (exit code {code})", "k.game_unproven": "A game may still be running from an earlier session and this PC would not say enough about it to be sure. Close Minecraft, or use Forget the running game in Settings, then press PLAY again.",
      "v.settings.forget_game": "Forget the running game", "v.settings.forget_game.note": "If the launcher thinks a game is still running and it is not, this clears that.", "v.settings.forget_game.button": "Clear it",
      "v.settings.forget_game.done": "Cleared. PLAY will start a game again.",
      "k.forget_game_running": "A game is running. Close it first.",
      "v.settings.restarting": "Restarting...", "v.settings.restart_failed": "The launcher could not restart itself: {why}", "v.settings.restart_unsupported": "Restarting needs the desktop app.",
      "v.settings.updates": "Check for updates",
      "v.settings.sub": "Language, memory, Java and updates.",
      "v.settings.never": "Never",
      "v.settings.memory.note": "Allocated to the game.",
      "v.settings.memory": "Memory",
      "v.settings.language.note": "Applies to the launcher and the game.",
      "v.settings.language": "Language",
      "v.settings.kicker": "SETTINGS",
      "v.settings.javaruntime": "Java runtime",
      "v.settings.java": "Java",
      "v.settings.graphics": "Graphics",
      "v.settings.general": "General",
      "v.settings.fullscreen.note": "The game opens on the whole screen.",
      "v.settings.fullscreen": "Start fullscreen",
      "v.settings.folder": "Open folder",
      "v.settings.browse": "Browse",
      "v.settings.auto": "Automatic",
      "v.settings.ask": "Ask me",
      "v.settings.about": "About",
      "v.servers.sub": "Your saved servers, ready to join.",
      "v.servers.kicker": "SERVERS",
      "v.servers.add": "Add server",
      "mods.catUi": "UI & Tweaks",
      "mods.catTech": "Tech & Automation",
      "mods.catPerf": "Performance",
      "mods.catMagic": "Magic",
      "mods.catAll": "All Mods",
      "mods.catAdventure": "Adventure & Biomes",
      "account.title": "Sign in",
      "account.offline": "Use offline",
      "account.note": "An offline account works right away. Sign in with Microsoft to show your real name and skin, and to play on servers.",
      "account.name": "Offline name",
      "account.ms": "Sign in with Microsoft",
      "account.cancel": "Cancel",
      "account.signout": "Sign out",
      "dialog.loader.title": "This profile has no loader",
      "dialog.loader.note": "The profile you picked is vanilla, so nothing would load the mods. It becomes a Fabric profile and the Minecraft version stays as it is.",
      "dialog.loader.cancel": "Cancel",
      "dialog.loader.confirm": "Make it Fabric and download",
      "k.checking_java": "Checking what is on this PC...",
      "k.installed": "Installed", "k.log": "LOG",
      "k.mod_missing": "APEX Menu has no build for Minecraft {v} ({loader}). The game starts without it.",
      "k.mod_missing_have": "Builds exist for {have}.",
      "k.minecraft_java_edition_launcher": "Minecraft: Java Edition launcher",
      "k.java_path": "Java path",
      "k.microsoft_sign_in": "Microsoft sign-in",
      "k.set_client_id": "Set client id",
      "k.browse": "Browse",
      "k.auto_detect": "Auto-detect",
      "k.hud_overlay": "HUD overlay",
      "k.fps_counter_keystrokes_and_minimap_over_the_l": "FPS counter, keystrokes and minimap over the launcher.",
      "k.home_background": "Home background",
      "k.the_picture_behind_the_home_screen": "The picture behind the home screen.",
      "k.change_background": "Change background",
      "k.reset_to_default": "Reset to default",
      "k.uninstall_apex_client": "Uninstall Apex Client",
      "k.general": "General",
      "k.appearance": "Appearance",
      "k.graphics": "Graphics",
      "k.java": "Java",
      "k.updates": "Updates",
      "k.about": "About",
      "k.download_mods_mods_browser": "DOWNLOAD MODS / MODS BROWSER",
      "k.explore_download_and_install_mods_directly_to": "Explore, download, and install mods directly to your game",
      "k.mods": "Mods",
      "k.modpacks": "Modpacks",
      "k.shaders": "Shaders",
      "k.resource_packs": "Resource Packs",
      "k.search_mods_e_g_create_optifine_jei": "Search mods (e.g., Create, OptiFine, JEI)...",
      "k.install": "INSTALL",
      "k.no_results_here_try_another_tab_or_version": "No results here. Try another tab or version.",
      "k.create": "Create",
      "k.import_mod_file_jar": "Import Mod File (.jar)",
      "k.toggle_label": "Toggle",
      "k.failed_upper": "FAILED",
      "k.installing_dots2": "Installing...",
      "k.updated_word": "Updated",
      "k.missing_prefix": "missing: ",
      "k.installing_ell": "Installing…",
      "k.checking_ell": "Checking…",
      "k.updating_ell": "Updating…",
      "k.perf_examples": "Sodium, Lithium, Ferrite Core, ImmediatelyFast",
      "k.mem_capped": "Set to {wanted} GB: this machine has {total} GB of RAM, and {max} GB is the most the game can be given. The saved {asked} GB would have been reduced at launch anyway.",
      "v.versions.reading": "Reading the version list from Mojang…",
      "k.add_mod_jar": "Add Mod (.jar)",
      "account.ms.step": "Open the link below and enter this code:",
      "k.java_auto_row_unchecked": "Auto · could not check",
      "k.err_no_reason_short": "the launcher did not say why",
      "k.e_dl_files": "Could not download {n} required files, so the game was not started. Check the connection and press PLAY again.",
      "k.e_dl_fabric": "Could not download a Fabric library, so the game was not started. Check the connection and press PLAY again.",
      "k.e_fabric_dl": "Fabric could not be downloaded for this version. Check the connection and press PLAY again.",
      "k.e_fabric_none": "Fabric has no build for this Minecraft version.",
      "k.e_java_dl": "Java {ver} could not be downloaded. Press PLAY to try again.",
      "k.e_java_unpack": "Java {ver} could not be unpacked. Press PLAY to try again.",
      "k.e_java_nobin": "Java {ver} was unpacked but has no bin folder. Press PLAY to try again.",
      "k.e_java_noexe": "Java {ver} was installed but its executable is missing. Press PLAY to try again.",
      "k.e_java_missing": "The Java this version needs was not found. Let the launcher download one, or pick one in Settings.",
      "k.e_java_old": "This Minecraft version needs Java {need}, and the launcher found an older one. Press PLAY and the launcher will get it.",
      "k.e_version_unknown": "That Minecraft version is not one Mojang publishes.",
      "k.e_game_running": "A game is already running. Close it, or use Forget the running game in Settings.",
      "k.e_no_profile": "There is no profile to start. Pick one and press PLAY again.",
      "k.e_no_profile_mods": "There is no profile yet, so there is no mods folder. Create a profile first.",
      "k.e_checksum": "The downloaded file did not match its checksum, so it was deleted. Try again.",
      "k.e_uninstall_os": "Uninstall only works on Windows.",
      "k.e_uninstall_none": "Windows has no uninstall entry for Apex Client.",
      "k.e_project_name": "Give the project a name (at least 2 characters).",
      "k.e_no_file": "There is no file for that loader and version.",
      "k.e_azure": "That does not look like an Azure application id.",
      "k.ms_contacting": "Contacting Microsoft…",
      "k.ms_signin_failed": "Could not start the sign-in.",
      "k.ms_id_rejected": "That client id was not accepted.",
      "k.update_all_mods": "Update all mods",
      "k.install_missing": "Install missing",
      "k.modrinth_unreachable": "Could not reach Modrinth.",
      "k.install_menu": "Install APEX Menu",
      "k.err_create_project": "Could not create the project.",
      "k.could_not_clear": "Could not clear it.",
      "k.mem_tight": "Allocated to the game. This machine has about {total} GB of RAM, which is less than Minecraft needs. {max} GB is the most it can be given and the game may still struggle.",
      "k.mem_plan": "Allocated to the game. This machine has {total} GB, so {max} GB is the most the game can be given.",
      "k.ms_id_prompt": "Azure application (client) id for Microsoft sign-in (leave empty to clear):",
      "k.ms_id_saved": "Saved. Microsoft sign-in is configured - try the account panel.",
      "k.ms_id_cleared": "Cleared. Microsoft sign-in not configured. Offline play works now.",
      "k.ms_id_save_failed": "Could not save the client id.",
      "k.err_unknown": "Unknown error",
      "k.installing_dots": "Installing...",
      "k.downloading_upper": "DOWNLOADING {pct}%",
      "k.veil_title": "Downloading mod",
      "k.theme": "Theme",
      "k.bg_packs": "Background packs",
      "k.bg_packs_note": "A moving one, or the still version of the same picture when you want the resources back.",
      "k.bg_default": "Default",
      "k.bg_green": "APEX green",
      "k.bg_ember": "Ember",
      "k.bg_sea": "Deep sea",
      "k.bg_still": "Still (saves resources)",

      "k.theme_note": "The look of the launcher. It changes as soon as you pick one.",
      "k.theme_classic": "Classic dark",
      "k.theme_glass_gold": "Glass - royal purple & gold",
      "k.theme_glass_neon": "Glass - neon",

      "k.veil_ready": "Getting the mod ready",
      "k.veil_copying": "Copying the mod",
      "k.veil_starting": "Starting the game",
      "k.veil_closing": "Closing the game",
      "k.veil_loading": "Loading your world",
      "k.veil_failed_title": "The game did not open",
      "k.veil_failed": "The mod is installed. Open the game again from Play.",
      "k.already_there": "Already there",
      "k.server_bad_address": "That does not look like a server address (for example mc.example.net or play.example.net:25565).",
      "k.uninstall_confirm": "Uninstall Apex Client? Your Minecraft data and mods are not touched.",
      "k.err_no_reason": "The launcher did not report a reason.",
      "k.java_auto_row": "Auto · Java {ver}",
      "k.java_auto_row_unknown": "Auto · not found",
      "k.st_mod_downloading": "Downloading {file} • {pct}%{speed}",
      "k.st_mod_file": "mod",
      "k.st_speed": " • {speed} MB/s",
      "k.prep_dl_java": "Downloading Java {ver}",
      "k.prep_dl_java_long": "Downloading Java {ver} - this happens once, it can take a few minutes",
      "k.prep_dl_files": "Downloading files",
      "k.prep_dl_files_long": "Downloading Minecraft files - still going",
      "k.prep_working_long": "Working: {step} - still going",
      "k.prep_unpack_java": "Unpacking Java {ver}",
      "k.prep_setup_fabric": "Setting up Fabric for {ver}",
      "k.prep_java": "Java {ver}",
      "k.prep_looking_java": "Looking for Java",
      "k.prep_checking_assets": "Checking assets",
      "k.prep_checking_files": "Checking files",
      "k.prep_dl_fabric": "Downloading Fabric libraries",
      "k.p_preparing": "Preparing...",
      "k.mods_suffix": " mods",
      "k.mods_count": "{shown} of {total} mods · {on} enabled",
      "dialog.profile.version": "Minecraft version",
      "dialog.field.name": "Name", "dialog.field.address": "Address", "dialog.loader": "Loader",
      "dialog.field.description": "Description", "dialog.field.minecraft": "Minecraft",
      "v.profiles.no_game_profile": "No game profile yet, so there is nothing to back up.",
      "dialog.cancel": "Cancel",
      "dialog.profile.name_ph": "My survival world",
      "k.p_stalled": "STILL {step} - NO PROGRESS FOR {secs}S. OPEN THE LOG.",
      "k.p_assets": "Downloading assets {pct}%",
      "k.p_working": "Working",
      "k.p_java": "Downloading Java {ver}{pct}",
      "k.p_starting": "Starting Minecraft {ver}",
      "k.p_running": "GAME RUNNING",
      "k.p_failed": "Launch failed",
      "k.p_failed_log": "Launch failed - see LOG",
      "k.t_running": "Minecraft is running.",
      "k.t_stopped_job": "Stopped the running job.",
      "k.t_nothing_running": "Nothing was running.",
      "k.t_menu_copied": "APEX Menu copied into {name}.",
      "k.t_menu_updated": "APEX Menu updated in {name}.",
      "k.t_menu_current": "APEX Menu is already up to date in {name}.",
      "k.t_files_added": "Added {n} mod files to {ver}.",
      "k.t_no_jars_added": "No .jar files were added.",
      "k.t_gfx_fps_backup": "Graphics set for FPS. Old options.txt saved as {name}",
      "k.t_gfx_fps_new": "Graphics set for FPS in a new options.txt.",
      "k.t_updated_mods": "Updated {n} mods{failed}.",
      "k.t_update_none": "Nothing was updated.",
      "k.t_update_failed_tail": ", {n} failed",
      "k.st_downloading": "Downloading {n} files ({speed} MB/s) • {pct}%",
      "k.st_java": "Java {ver}: {what}{mb}",
      "k.st_java_downloading": "downloading",
      "k.st_java_preparing": "preparing",
      "k.st_launch_failed": "Launch failed: {why}",
      "k.st_no_version": "Launch failed: no Minecraft version is selected.",
      "k.store_off": "اللانشر مش قادر يحفظ إعداداتك في الجلسة دي: برنامج تاني على الجهاز واخد المنفذ اللي بيحفظ فيه اسمك ولغتك. اقفل البرنامج التاني وأعد فتح اللانشر.",
      "k.store_off_en": "This session cannot keep your settings: another program is using the port Apex Client saves your name and language on. Close it and reopen the launcher.",
      "k.loader_note": "This profile is vanilla, so nothing in it can load mods. Converting it to Fabric lets the mod work, and the Minecraft version stays {ver}.",
      "k.loader_convert": "Convert to Fabric and install",
      "k.loader_cannot_check": "The launcher cannot check Fabric for this version right now.",
      "k.loader_none": "Minecraft {ver} has no Fabric build, so this profile cannot take mods. Pick a version that has one in the version bar.",
      "k.loader_nearest": "Minecraft {ver} has no Fabric build. The nearest versions that do: {list}",
      "k.loader_switch_to": "Switch to {ver}",
      "k.loader_could_not_save": "The profile could not be saved: {why}",
      "k.lib_needs_loader": "The selected profile is vanilla, so it cannot run mods. Press INSTALL on any mod and the launcher offers to convert the profile to Fabric first.",
      "k.mod_versions": "This mod is available for: {list}",
      "k.mod_no_version": "No file of this mod matches this Minecraft version and loader.",
      "k.pf_need_title": "A profile is needed before adding mods",
      "k.pf_need_note": "A profile is the folder your mods go into, so the launcher needs one before the first mod.",
      "k.pf_need_create": "Create it and install",
      "k.st_installed": "Installed {ver} - ready to play",
      "k.st_ready": "Ready to play",
      "k.st_running": "Minecraft is running",
      "k.st_starting": "Starting Minecraft {ver}",
      "k.st_starting_short": "Starting...",
      "k.t_add_needs_desktop": "Adding mod files needs the desktop app.",
      "k.t_added_perf": "Added {n} performance mods to {name}.",
      "k.t_all_newest": "Every installed mod is already the newest build for {ver} ({n} checked).",
      "k.t_cleared_downloads": "Cleared the finished downloads from this list ({left} still in progress).",
      "k.t_could_not_add": "Could not add the file: {why}",
      "k.t_could_not_check": "Could not check: {why}",
      "k.t_could_not_install": "Could not install: {why}",
      "k.t_could_not_optimize": "Could not optimize: {why}",
      "k.t_could_not_read_profiles": "Could not read the profile list: {why}",
      "k.t_could_not_save_profile": "Could not save this profile: {why}",
      "k.t_profile_created": "Profile {name} created - it starts with an empty mods folder.",
      "k.f_name_short": "Give the profile a name (at least 2 characters).",
      "k.f_pick_version": "Pick a Minecraft version.",
      "k.t_could_not_stop": "Could not stop: {why}",
      "k.t_export_failed": "Export failed: {why}",
      "k.t_exported": "Exported {n} files ({mb} MB) to {path}",
      "k.t_import_failed": "Import failed: {why}",
      "k.t_imported": "Imported {name} - reloading the profile list.",
      "k.t_install_failed": "Install failed: {why}",
      "k.t_installed_unverified": "Minecraft {ver} is installed, but some files could not be checked. Press PLAY; the log has the details.",
      "k.t_installed_verified": "Minecraft {ver} is installed, and every file was checked against its hash.",
      "k.t_java_saved": "Java path saved.",
      "k.t_joining": "Joining {name} - the address is on the clipboard too.",
      "k.t_launch_failed": "Launch failed: {why}",
      "k.t_loaded": "Fabric loaded {n} mods.",
      "k.t_menu_copy_failed": "Could not copy APEX Menu: {why}",
      "k.t_menu_not_copied": "APEX Menu was not copied: {why}",
      "k.t_moved_copies": "Moved {n} older copies to mods-disabled",
      "k.t_moved_old_menu": "Moved {n} older APEX Menu jar to mods-disabled",
      "k.t_ms_cleared": "Microsoft client id cleared.",
      "k.t_ms_saved": "Microsoft client id saved.",
      "k.t_needs_desktop": "Needs the desktop app.",
      "k.t_needs_desktop_downloads": "Downloads need the desktop app.",
      "k.t_no_reason": "no reason given",
      "k.t_nothing_checked": "Nothing could be checked for {ver}, so this is not a clean result. Try again.",
      "k.t_pick_profile": "Pick a profile first.",
      "k.t_profile_not_remembered": "This profile will not be remembered: {why}",
      "k.t_project_created": "Project created: {name} ({id})",
      "k.t_ram": "The game will use {gb} GB of RAM.",
      "k.t_removed": "Removed {name}.",
      "k.t_saved": "Saved {name}.",
      "k.t_signed_in": "Signed in as {name}",
      "k.t_stalled": "Minecraft has not moved for {s} seconds. The log has the reason.",
      "k.t_unknown_reason": "unknown reason",
      "k.t_update_cancelled": "Update cancelled.",
      "k.t_update_failed": "Update failed: {why}",
},
    ar: {
      "nav.home": "الرئيسية", "nav.versions": "الإصدارات", "nav.mods": "المودات", "nav.skins": "الجلود",
      "nav.download": "تنزيل المودات", "nav.installed": "المودات المثبتة", "nav.downloads": "التنزيلات الجارية",
      "nav.servers": "السيرفرات", "v.servers.title": "متصفح السيرفرات", "nav.settings": "الإعدادات",
      "nav.profiles": "البروفايلات والتحسين",
      "v.profiles.kicker": "بروفايلات اللعب والمشاركة (أكواد الحزم)",
      "v.profiles.title": "بروفايلات اللعب والأكواد القابلة للمشاركة",
      "v.profiles.sub": "إعداد لكل طريقة بتلعب بيها، وكود تشاركه.",
      "v.profiles.active": "البروفايل النشط",
      "v.profiles.no_game_profile": "مفيش بروفايل لعب لسه، فمفيش حاجة أعملها نسخة احتياطية.",
      "v.profiles.share": "شارك الحزمة / كود البروفايل",
      "v.profiles.share_title": "شارك إعدادك مع أصحابك!",
      "v.profiles.copy": "انسخ الكود",
      "v.profiles.backups": "النسخ الاحتياطية",
      "v.profiles.check": "فحص المودات",
      "v.profiles.check_btn": "افحص مودات البروفايل ده",
      "v.profiles.checking": "بنقرا الملفات...",
      "v.profiles.check_clean": "مفيش تعارض: اتفحص {n} مود.",
      "v.profiles.check_count": "{n} حاجات محتاجة تظبيط.",
      "v.profiles.check_count_one": "حاجة واحدة محتاجة تظبيط.",
      "v.profiles.check_failed": "الفحص ما قدرش يقرا البروفايل.",
      "v.profiles.f_duplicate": "نفس المود موجود مرتين في الفولدر: {id} ({files}). سيب واحد.",
      "v.profiles.f_wrong_mc": "{name} متعمل لماينكرافت {wants}، والبروفايل ده {minecraft}.",
      "v.profiles.f_fabric_api": "{mods} محتاجين Fabric API ومش موجود في البروفايل.",
      "v.profiles.f_missing_dep": "{name} محتاج {needs} ومش موجود في البروفايل.",
      "v.profiles.f_dep_version": "{name} محتاج {needs} {wants}، والموجود {has}.",
      "v.profiles.f_conflict": "{name} بيقول إنه بيتعارض مع {other} ({otherFile}).",

      "v.profiles.backups_for": "للبروفايل {name} ({version} {loader}).",
      "v.profiles.reason_manual": "اتاخدت بإيدك",
      "v.profiles.reason_install": "قبل تركيب {mod}",
      "v.profiles.reason_rollback": "قبل الرجوع لنسخة",
      "v.profiles.files_one": "{n} ملف",
      "v.profiles.files_many": "{n} ملف",
      "v.profiles.backup_now": "اعمل نسخة احتياطية للبروفايل ده",
      "v.profiles.no_backups": "مفيش نسخ احتياطية لسه. بتتعمل لوحدها قبل تركيب أي مود.",
      "v.profiles.restore": "رجّع",
      "v.profiles.restoring": "بنرجّع البروفايل...",
      "v.profiles.restored": "رجعنا {n} ملف، واتشال {m}، وكل ملف اتطابق مع النسخة.",
      "v.profiles.restore_failed": "الرجوع ما كملش، فمفيش حاجة اتقالت إنها رجعت.",
      "v.profiles.backing_up": "بنعمل نسخة احتياطية...",
      "v.profiles.backup_taken": "النسخة اتاخدت: {n} ملف.",
      "v.profiles.backup_failed": "النسخة ما اتاخدتش.",

      "v.profiles.share_btn": "شارك",
      "v.profiles.share_note": "أي حد معاه الكود ده يقدر يظبط نفس المودات والكيبورد وشكل الشاشة.",
      "v.profiles.import": "استورد كود",
      "v.profiles.import_ph": "APEX-XXXX-XXXX-XXXX",
      "v.profiles.optimizer": "الذاكرة وتحسين جافا",
      "v.profiles.total_ram": "إجمالي رام الجهاز",
      "v.profiles.z_rec": "المفضل ٤-٦ جيجا",
      "v.profiles.z_caution": "خد بالك أكتر من ٨ جيجا",
      "v.profiles.z_bad": "قليل أقل من ٢ جيجا",
      "v.profiles.toggles": "خيارات التشغيل",
      "v.profiles.opt_g1gc": "تحسين جمع المهملات في جافا (G1GC)",
      "v.profiles.opt_precompile": "تجهيز الشيدرز والقطع مقدماً",
      "v.profiles.opt_ram": "تفريغ رام الخلفية عند تشغيل اللعبة",
      "v.profiles.opt_chunks": "تحميل القطع على أكتر من مسار",
      "k.pf_active": "(النشط)",
      "k.pf_pvp": "قتال وسرعة",
      "k.pf_pvp_sub": "مدى رؤية قريب، الجزيئات مقفولة، شاشة بسيطة",
      "k.pf_survival": "بقاء وشيدرز",
      "k.pf_survival_sub": "مدى رؤية بعيد، شيدرز Iris، شاشة كاملة",
      "k.pf_minigames": "ميني جيمز / سكاي وارز",
      "k.pf_minigames_sub": "كيبورد مخصص وتتبع البينج، جرافيكس عادي",

      "v.profiles.save_launch": "احفظ وافتح اللعبة",
      "k.pf_ram_ok": "توزيع مثالي - {gb} مخصصة.",
      "k.pf_ram_low": "قليلة أوي - اللعبة هتقطع وممكن ما تفتحش.", "k.pf_ram_fit": "ظبطها على اللي جهازي يقدر عليه",
      "k.pf_ram_high": "أكتر من كده نادراً ما يفيد وممكن يبطّأ الجهاز.",
      "k.pf_ram_over_machine": "الجهاز ده عنده {total}. البروفايل ده طالب أكتر من كده.",
      "k.pf_copied": "الكود اتنسخ.",
      "k.pf_copy_failed": "ما قدرتش أنسخ - علّم على الكود وانسخه.",
      "k.pf_share_copied": "المشاركة مش متاحة هنا، فالكود اتنسخ بدالها.",
      "k.pf_share_unavailable": "المشاركة مش متاحة على الجهاز ده.",
      "k.pf_import_bad": "ده مش كود حزمة - بيبدأ بـ APEX-.",
      "k.pf_import_damaged": "الكود ده ناقص أو فيه حاجة غلط.",
      "k.pf_import_schema": "الكود ده معمول بنسخة تانية من اللانشر (schema {v}).",
      "k.pf_import_incomplete": "الكود ده مش بيقول أنهي إصدار أو لودر.",
      "v.crash.kicker": "اللعبة ما فتحتش",
      "v.crash.evidence": "من سجل اللعبة نفسها",
      "v.crash.close": "اقفل",
      "k.crash_no_lines": "السجل مكنش فيه سطر بيقول السبب.",
      "k.crash_files": "التقرير: {f}",
      "k.crash_no_file": "مفيش تقرير كراش اتكتب؛ السطور اللي فوق من سجل اللعبة.",
      "k.crash_memory_done": "الذاكرة اتزودت من {was} لـ {now}. افتح اللعبة تاني عشان تتطبق.",
      "k.crash_fix_done": "اتعمل.",
      "k.crash_fix_failed": "الصلح ما نفعش.",
      "k.crash_fix_unavailable": "النسخة دي ما تقدرش تعمل الصلح ده.",
      "k.crash_k_mod": "المود ما قدرش يتحمّل",
      "k.crash_k_memory": "اللعبة خلصت الذاكرة",
      "k.crash_k_java": "نسخة جافا دي قديمة على ماينكرافت دي",
      "k.crash_k_mod_throw": "مود رمى خطأ عند مكان العطل",
      "k.crash_k_unknown": "السبب مش مؤكد من التقرير ده",
      "k.crash_fix_disable": "عطّل {mod}",
      "k.crash_fix_memory": "زوّد ذاكرة اللعبة",
      "k.crash_fix_java": "استخدم جافا الأحدث اللي على الجهاز",
      "k.pf_what": "<b>{mcv}</b> · {ld} · <b>{ram}</b> · {opts} · <b>{n}</b> مود",
      "k.pf_what_none": "مفيش تحسينات مفعّلة",
      "k.pf_t_g1gc": "G1GC",
      "k.pf_t_precompile": "تجهيز مسبق",
      "k.pf_t_ram": "تفريغ الرام",
      "k.pf_t_chunks": "قطع متعددة المسارات",
      "k.pf_import_name": "بروفايل مستورد",
      "k.pf_import_summary": "{n} مود، {mcv} {ld}",
      "k.pf_import_unknown": "مفيش بروفايل على الجهاز ده مطابق للكود.",
      "k.pf_import_ok": "اتعمل استيراد. {n} مود على {mcv} {ld} - مفيش حاجة اتركبت لسه.",
      "k.pf_import_suffix": "(مستورد)",

      "news.title": "الجديد",
      "news.body": "صور التحديث لأحدث نسخة 26.4.1",
      "news.slide2": "مكتبة المودات: بحث وفلاتر وأرقام تحميل حقيقية",
      "news.slide3": "ملاحظات إصدار 26.4.1 والإصلاحات في هذا البناء",
      "news.third": "ملاحظات الإصدار", "news.third.body": "ملاحظات ومشاكل معروفة",
      "account.online": "متصل", "versions.label": "الإصدارات", "k.version_one": "الإصدار", "status.ready": "جاهز للعب",
      "play": "العب",
      "mods.installApex": "تثبيت APEX Menu", "mods.addJar": "إضافة مود (.jar)",
      "mods.all": "الكل", "mods.enabled": "مُفعّل", "mods.disabled": "معطّل",
      "v.downloads.title": "التنزيلات والتحديثات", "v.downloads.sub": "إدارة إصدارات اللعبة والملفات والتنزيلات",
      "v.downloads.install_new": "تثبيت إصدار جديد", "v.downloads.clear": "مسح المكتمل",
      "v.downloads.search": "ابحث في التنزيلات...",
      "dl.all": "الكل", "dl.downloading": "جاري التنزيل", "dl.done": "مكتمل", "dl.cancel": "إلغاء",
      "dl.empty": "لا شيء قيد التنزيل الآن. تظهر الملفات هنا عند الضغط على PLAY أو تثبيت مود.",
      "v.skins.signin_title": "الجلود محتاجة تسجيل دخول بمايكروسوفت",
      "v.skins.signin_note": "الجلد والكيب مرتبطان بحساب Minecraft. سجّل الدخول بمايكروسوفت لتستخدمهما؛ لا شيء تضبطه هنا.",
      "v.skins.signin_btn": "تسجيل الدخول",
      "v.servers.search": "ابحث في السيرفرات",
      "v.servers.join": "انضم",
      "v.servers.remove": "احذف",
      "v.servers.saved_one": "سيرفر واحد محفوظ على الجهاز ده.",
      "v.servers.saved_many": "{n} سيرفرات محفوظة على الجهاز ده.",
      "v.servers.join_unreachable": "السيرفر ما ردش، فالدخول مش هينفع.",
      "v.servers.checking": "بنفحص...",
      "v.servers.players": "{online}/{max} متصل",
      "v.servers.answered": "رد علينا",
      "v.servers.unreachable": "ما قدرناش نوصل للسيرفر",
      "v.servers.empty": "لا توجد سيرفرات محفوظة بعد. أضف سيرفرًا بعنوانه (مثال mc.hypixel.net).",
      "dialog.profile.title": "بروفايل جديد",
      "dialog.profile.note": "لكل بروفايل موداته وإعداداته وعوالِمه الخاصة. لا شيء مشترك مع بروفايل آخر.",
      "dialog.profile.name": "الاسم", "dialog.profile.loader": "اللودر",
      "dialog.field.name": "الاسم", "dialog.field.address": "العنوان", "dialog.loader": "اللودر",
      "dialog.field.description": "الوصف", "dialog.field.minecraft": "ماينكرافت",
      "k.store_off_en": "الجلسة دي مش قادرة تحفظ إعداداتك: برنامج تاني على الجهاز بيستخدم البورت اللي أبيكس كلاينت بيحفظ عليه اسمك ولغتك. اقفله وافتح اللانشر تاني.",
      "dialog.profile.vanilla": "فانيلا (بدون مودات)", "dialog.profile.create": "إنشاء بروفايل",
      "dialog.server.title": "إضافة سيرفر",
      "dialog.server.note": "يُحفظ على هذا الجهاز. الانضمام يشغّل اللعبة ويدخل السيرفر مباشرة.",
      "dialog.server.save": "حفظ السيرفر",
      "dialog.mod.title": "إنشاء مشروع مود",
      "dialog.mod.note": "ينشئ مجلد مشروع فعلي مع ملف اللودر، ويظهر تحت المودات المثبتة.",
      "dialog.mod.create": "إنشاء المشروع",
      "k.profiles": "البروفايلات", "k.versions_word": "الإصدارات",
      "k.search_mods_short": "ابحث في المودات...", "k.no_mods_for_version": "لا توجد مودات مثبّتة لـ {v} بعد. ثبّت واحدًا من تنزيل المودات.",
      "k.mods_word": "مودات", "k.mods_manager": "مدير المودات / المكتبة", "k.desktop_only": "من تطبيق الديسكتوب بس", "k.no_mods_yet": "لا توجد مودات مثبّتة لهذا البروفايل بعد.", "k.search_hint": "اكتب في خانة البحث لتجد مودات على Modrinth.",
      "k.auto_java": "تلقائي - Java المناسب لهذا الإصدار", "k.open_browser": "افتح المتصفح",
      "k.ms_waiting": "مستنيينك تخلص في المتصفح...",
      "k.checking_pc": "بنتأكد إيه الموجود على الجهاز...",
      "k.install_new_version": "تثبيت إصدار جديد",

      "perf.label": "مودات الأداء", "k.pick_profile_first": "اختر بروفايل أولًا", "k.status_ready_mods": "جاهز للعب ({on} من {n} مود محمّل)", "k.mods_folder_unreadable": "تعذّرت قراءة مجلد المودات", "k.install_failed": "التثبيت لم يكتمل. جرّب مرة أخرى.", "k.toggle_failed": "تعذّر تشغيل هذا المود أو إيقافه.", "k.multi_copy": "فيه {n} نسخ من المود ده في الفولدر: {v}", "k.disable_older": "اقفل النسخة القديمة", "k.older_disabled": "النسخة القديمة اتقفلت، والجديدة لسه شغالة.", "k.java_unusable": "هذا الملف ليس Java صالحًا.", "k.detected": "تم الكشف", "k.java_reset": "تمت إعادة كشف Java.", "perf.install": "تثبيت الناقص",
      "opt.run": "تحسين الإعدادات", "upd.all": "تحديث كل المودات",
      "prof.export": "تصدير بروفايل", "prof.import": "استيراد بروفايل",
      "k.versions_match": "إصدار مطابق",
      "k.versions_from_mojang": "إصدار من موجانج.",
      "k.versions_showing": "بيظهر",
      "k.versions_all": "بيظهر {n} إصدار مباشرة من موجانج.",
      "k.versions_filtered": "يظهر {shown} من {total} إصدار مطابق لـ «{q}»",
      "k.ms_read_failed": "تعذّر قراءة إعدادات الدخول. اللعب بالحساب المحلي يعمل.",
      "k.ms_howto": "تسجيل الدخول بمايكروسوفت يحتاج معرّف تطبيق خاصًا بك: اضغط تعيين معرّف التطبيق، والصق Application (client) id لتطبيق Azure تملكه (portal.azure.com ثم App registrations ثم تطبيقك)، وفعّل public client flows، ثم سجّل الدخول من لوحة الحساب. اللعب بالحساب المحلي يعمل.",
      "k.ms_configured_tail": ". سجّل الدخول من لوحة الحساب.",
      "k.ms_configured": "متظبط — معرّف تطبيق أزور ",
      "k.ms_configured_full": "متظبط — معرّف تطبيق أزور {id}. سجّل الدخول من لوحة الحساب.",
      "k.java_word": "جافا",
      "k.using": "بيستخدم",
      "k.java_needs_desktop": "معرفة جافا محتاجة تطبيق الديسكتوب.",
      "k.search_versions": "ابحث في الإصدارات",
      "k.end_of_results": "خلصت النتائج",
      "k.loading_more": "بنجيب المزيد…",
      "k.downloads_word": "تنزيل",
      "k.checking": "بنتأكد...",
      "k.java_check_failed": "تعذّر التحقق من Java.",
      "k.try_again": "جرّب تاني",
      "k.modrinth_down": "تعذّر الوصول إلى Modrinth.",
      "k.import_jar": "استيراد ملف مود (.jar)",
      "k.label_sort": "الترتيب:",
      "k.label_loader": "نوع المود لودر:",
      "k.label_minecraft": "ماين كرافت:",
      "k.sort_updated": "اتحدّث قريب",
      "k.sort_newest": "الأحدث",
      "k.sort_follows": "الأكثر متابعة",
      "k.sort_relevance": "الأكثر صلة",
      "k.sort_downloads": "الأكثر تحميلًا",
      "k.snapshot": "تجريبي",
      "k.release": "إصدار",
      "k.update_available": "تحديث متاح",
      "k.disabled": "معطّل",
      "k.enabled": "مُفعّل", "k.disabled": "معطّل",
      "k.mods_manager": "مدير المودات / المكتبة",
      "k.no_java_note": "لا يوجد Java على هذا الجهاز. زر اللعب سينزّل إصدار Java الذي يحتاجه هذا الإصدار (Java 25 لـ 26.x) في المرة الأولى.",
      "k.ms_needs_desktop_offline": "الدخول بمايكروسوفت محتاج تطبيق الديسكتوب. اللعب بالحساب المحلي شغال.",
      "k.ms_needs_desktop": "الدخول بمايكروسوفت محتاج تطبيق الديسكتوب.",
      "v.versions.sub": "كل إصدار بينزّله موجانج، جاهز للتثبيت.",
      "v.versions.kicker": "الإصدارات",
      "v.skins.sub": "جلدك وكابك من حسابك مباشرة.",
      "v.skins.kicker": "الجلود",
      "v.settings.version": "الإصدار",
      "v.settings.updates.note": "مع بداية التشغيل وكل 10 دقائق.",
      "v.settings.restart": "إعادة تشغيل Apex Client", "v.settings.restart.note": "بيقفل النافذة ويفتحها تاني.", "v.settings.restart.button": "إعادة التشغيل",
      "k.game_unrecorded": "ماينكرافت شغالة، بس اللانشر ما قدرش يسجّل إنها شغالة. لو عملت رستارت دلوقتي مش هيعرف إن فيه لعبة شغالة.",
      "k.game_unproven": "ممكن تكون فيه لعبة من مرة قبل كده لسه شغالة، والجهاز مش قال معلومات كفاية أتأكد. اقفل ماينكرافت، أو استخدم «انسَ اللعبة الشغالة» في الإعدادات، وبعدين اضغط PLAY تاني.",
      "v.settings.forget_game": "انسَ اللعبة الشغالة", "v.settings.forget_game.note": "لو اللانشر فاكر إن فيه لعبة شغالة وهي مش شغالة، ده بيمسح الفكرة دي.", "v.settings.forget_game.button": "امسحها",
      "v.settings.forget_game.done": "اتمسحت. PLAY هتشغّل اللعبة تاني.",
      "k.forget_game_running": "فيه لعبة شغالة. اقفلها الأول.",
      "v.settings.restarting": "بيعيد التشغيل...", "v.settings.restart_failed": "اللانشر ما قدرش يعيد تشغيل نفسه: {why}", "v.settings.restart_unsupported": "إعادة التشغيل محتاجة تطبيق الديسكتوب.",
      "v.settings.updates": "التحقق من التحديثات",
      "v.settings.sub": "اللغة والذاكرة وجافا والتحديثات.",
      "v.settings.never": "أبدًا",
      "v.settings.memory.note": "المساحة المخصّصة للعبة.",
      "v.settings.memory": "الذاكرة",
      "v.settings.language.note": "بتنطبق على اللانشر واللعبة.",
      "v.settings.language": "اللغة",
      "v.settings.kicker": "الإعدادات",
      "v.settings.javaruntime": "بيئة جافا",
      "v.settings.java": "جافا",
      "v.settings.graphics": "الرسوميات",
      "v.settings.general": "عام",
      "v.settings.fullscreen.note": "اللعبة بتفتح على الشاشة كلها.",
      "v.settings.fullscreen": "البدء بملء الشاشة",
      "v.settings.folder": "فتح المجلد",
      "v.settings.browse": "اختيار",
      "v.settings.auto": "تلقائي",
      "v.settings.ask": "اسألني",
      "v.settings.about": "حول",
      "v.servers.sub": "سيرفراتك المحفوظة، جاهزة للدخول.",
      "v.servers.kicker": "السيرفرات",
      "v.servers.add": "إضافة سيرفر",
      "mods.catUi": "واجهة وتعديلات",
      "mods.catTech": "تقنية وأتمتة",
      "mods.catPerf": "أداء",
      "mods.catMagic": "سحر",
      "mods.catAll": "كل المودات",
      "mods.catAdventure": "مغامرة وبيومات",
      "account.title": "تسجيل الدخول",
      "account.offline": "استخدام حساب محلي",
      "account.note": "الحساب المحلي يعمل مباشرة. سجّل بمايكروسوفت ليظهر اسمك وجلدك الحقيقي وتلعب على السيرفرات.",
      "account.name": "اسم الحساب المحلي",
      "account.ms": "الدخول بمايكروسوفت",
      "account.cancel": "إلغاء",
      "account.signout": "تسجيل الخروج",
      "dialog.loader.title": "البروفايل ده من غير لودر",
      "dialog.loader.note": "البروفايل اللي مختاره فانيلا، يعني مفيش حاجة تشغّل المودات. هنحوّله لفابريك عشان المود يشتغل، وإصدار ماينكرافت هيفضل زي ما هو.",
      "dialog.loader.cancel": "إلغاء",
      "dialog.loader.confirm": "حوّله لفابريك ونزّل",
      "k.checking_java": "بنتأكد إيه الموجود على الجهاز...",
      "k.installed": "مثبّت", "k.log": "السجل",
      "k.mod_missing": "مود APEX غير مبني لماين كرافت {v} ({loader}). اللعبة ستفتح من دونه.",
      "k.mod_missing_have": "النسخ المتاحة: {have}.",
      "k.minecraft_java_edition_launcher": "لانشر ماين كرافت: جافا إديشن",
      "k.java_path": "مسار جافا",
      "k.microsoft_sign_in": "تسجيل الدخول بمايكروسوفت",
      "k.set_client_id": "تعيين معرّف التطبيق",
      "k.browse": "اختيار",
      "k.auto_detect": "كشف تلقائي",
      "k.hud_overlay": "طبقة المعلومات",
      "k.fps_counter_keystrokes_and_minimap_over_the_l": "عدّاد الإطارات والكيبورد والخريطة فوق اللانشر.",
      "k.home_background": "خلفية الرئيسية",
      "k.the_picture_behind_the_home_screen": "الصورة اللي ورا الشاشة الرئيسية.",
      "k.change_background": "تغيير الخلفية",
      "k.reset_to_default": "رجوع للافتراضي",
      "k.uninstall_apex_client": "إزالة Apex Client",
      "k.general": "عام",
      "k.appearance": "الشكل",
      "k.graphics": "الرسوميات",
      "k.java": "جافا",
      "k.updates": "التحديثات",
      "k.about": "حول",
      "k.download_mods_mods_browser": "تنزيل المودات / متصفح المودات",
      "k.explore_download_and_install_mods_directly_to": "اكتشف مودات ونزّلها وثبّتها في لعبتك مباشرة.",
      "k.mods": "مودات",
      "k.modpacks": "حزم المودات",
      "k.shaders": "شيدرز",
      "k.resource_packs": "باكدجات الموارد",
      "k.search_mods_e_g_create_optifine_jei": "ابحث عن مود (مثال: Create أو OptiFine أو JEI)...",
      "k.install": "تثبيت",
      "k.no_results_here_try_another_tab_or_version": "لا توجد نتائج هنا. جرّب تبويبًا أو إصدارًا آخر.",
      "k.create": "إنشاء",
      "k.import_mod_file_jar": "استيراد ملف مود (.jar)",
      "k.toggle_label": "تشغيل/إيقاف",
      "k.failed_upper": "فشل",
      "k.installing_dots2": "بثبّت...",
      "k.updated_word": "اتحدّث",
      "k.missing_prefix": "ناقص: ",
      "k.installing_ell": "بثبّت…",
      "k.checking_ell": "بفحص…",
      "k.updating_ell": "بحدّث…",
      "k.perf_examples": "Sodium, Lithium, Ferrite Core, ImmediatelyFast",
      "k.mem_capped": "اتظبط على {wanted} جيجا: الجهاز فيه {total} جيجا رام، وأقصى حاجة تتديها للعبة {max} جيجا. الـ {asked} جيجا اللي كانت محفوظة كانت هتتقلل عند التشغيل على أي حال.",
      "v.versions.reading": "بقرا لستة الإصدارات من موجانج…",
      "k.add_mod_jar": "ضيف مود (.jar)",
      "account.ms.step": "افتح اللينك اللي تحت واكتب الكود ده:",
      "k.java_auto_row_unchecked": "تلقائي · ما قدرتش أتأكد",
      "k.err_no_reason_short": "اللانشر ما قالش السبب",
      "k.e_dl_files": "ما قدرتش أنزّل {n} ملف مطلوب، فاللعبة ما اشتغلتش. اتأكد من النت واضغط PLAY تاني.",
      "k.e_dl_fabric": "ما قدرتش أنزّل مكتبة فابريك، فاللعبة ما اشتغلتش. اتأكد من النت واضغط PLAY تاني.",
      "k.e_fabric_dl": "فابريك ما اتنزّلتش للإصدار ده. اتأكد من النت واضغط PLAY تاني.",
      "k.e_fabric_none": "فابريك ملهاش نسخة للإصدار ده من ماينكرافت.",
      "k.e_java_dl": "جافا {ver} ما اتنزّلتش. اضغط PLAY عشان تجرب تاني.",
      "k.e_java_unpack": "ما قدرتش أفك ضغط جافا {ver}. اضغط PLAY عشان تجرب تاني.",
      "k.e_java_nobin": "جافا {ver} اتفكت بس مفيش فيها مجلد bin. اضغط PLAY عشان تجرب تاني.",
      "k.e_java_noexe": "جافا {ver} اتثبتت بس ملف التشغيل مش موجود. اضغط PLAY عشان تجرب تاني.",
      "k.e_java_missing": "الجافا اللي الإصدار ده محتاجها مش موجودة. سيب اللانشر ينزّلها، أو اختار واحدة من الإعدادات.",
      "k.e_java_old": "الإصدار ده محتاج جافا {need}، واللانشر لقى واحدة أقدم. اضغط PLAY وهو هينزّلها.",
      "k.e_version_unknown": "الإصدار ده مش من الإصدارات اللي موجانج بتنزلها.",
      "k.e_game_running": "فيه لعبة شغالة خلاص. اقفلها، أو استخدم \"انسَ اللعبة الشغالة\" في الإعدادات.",
      "k.e_no_profile": "مفيش بروفايل يتشغّل. اختار واحد واضغط PLAY تاني.",
      "k.e_no_profile_mods": "مفيش بروفايل لسه، فمفيش مجلد مودات. اعمل بروفايل الأول.",
      "k.e_checksum": "الملف اللي اتنزّل ما طابقش الـ checksum، فاتمسح. جرّب تاني.",
      "k.e_uninstall_os": "الإزالة بتشتغل على ويندوز بس.",
      "k.e_uninstall_none": "ويندوز مفيهوش إدخال إزالة لـ Apex Client.",
      "k.e_project_name": "اكتب اسم للمشروع (حرفين على الأقل).",
      "k.e_no_file": "مفيش ملف للودر والإصدار دول.",
      "k.e_azure": "ده مش شكل معرّف تطبيق Azure.",
      "k.ms_contacting": "بنتواصل مع مايكروسوفت…",
      "k.ms_signin_failed": "ما قدرتش أبدأ تسجيل الدخول.",
      "k.ms_id_rejected": "المعرّف ده مش مقبول.",
      "k.update_all_mods": "حدّث كل المودات",
      "k.install_missing": "ثبّت الناقص",
      "k.modrinth_unreachable": "ما قدرتش أوصل لـ Modrinth.",
      "k.install_menu": "ثبّت APEX Menu",
      "k.err_create_project": "ما قدرتش أعمل المشروع.",
      "k.could_not_clear": "ما قدرتش أمسحه.",
      "k.mem_tight": "المخصص للعبة. الجهاز ده فيه حوالي {total} جيجا رام، وده أقل من اللي ماينكرافت محتاجاه. أقصى حاجة ممكن تاخدها {max} جيجا واللعبة ممكن تعلّ.",
      "k.mem_plan": "المخصص للعبة. الجهاز فيه {total} جيجا، فأقصى حاجة تتديها للعبة {max} جيجا.",
      "k.ms_id_prompt": "معرّف تطبيق Azure لتسجيل الدخول بمايكروسوفت (سيبه فاضي عشان تمسحه):",
      "k.ms_id_saved": "اتحفظ. تسجيل الدخول بمايكروسوفت اتظبط - جرّبه من لوحة الحساب.",
      "k.ms_id_cleared": "اتمسح. تسجيل الدخول بمايكروسوفت مش متظبط. اللعب أوفلاين شغال.",
      "k.ms_id_save_failed": "ما قدرتش أحفظ المعرّف.",
      "k.err_unknown": "خطأ مش معروف",
      "k.installing_dots": "بثبّت...",
      "k.downloading_upper": "بننزّل {pct}%",
      "k.veil_title": "بننزّل المود",
      "k.theme": "الثيم",
      "k.bg_packs": "باقات الخلفيات",
      "k.bg_packs_note": "خلفية بتتحرك، أو نفس الصورة ثابتة لما تحب توفر موارد الجهاز.",
      "k.bg_default": "الافتراضي",
      "k.bg_green": "أخضر APEX",
      "k.bg_ember": "جمر",
      "k.bg_sea": "بحر غامق",
      "k.bg_still": "ثابتة (بتوفر موارد)",

      "k.theme_note": "شكل اللانشر. بيتغير أول ما تختار.",
      "k.theme_classic": "الغامق الكلاسيكي",
      "k.theme_glass_gold": "زجاجي - بنفسجي ملكي وذهبي",
      "k.theme_glass_neon": "زجاجي - نيون",

      "k.veil_ready": "بنجهّز المود",
      "k.veil_copying": "بننسخ المود",
      "k.veil_starting": "بنشغّل اللعبة",
      "k.veil_closing": "بنقفل اللعبة",
      "k.veil_loading": "بنحمّل عالمك",
      "k.veil_failed_title": "اللعبة ما فتحتش",
      "k.veil_failed": "المود اتركب. افتح اللعبة تاني من زر اللعب.",
      "k.already_there": "موجود خلاص",
      "k.server_bad_address": "ده مش شكل عنوان سيرفر (مثال: mc.example.net أو play.example.net:25565).",
      "k.uninstall_confirm": "تشيل Apex Client؟ بيانات ماينكرافت والمودات مش هتتأثر.",
      "k.err_no_reason": "اللانشر ما قالش السبب.",
      "k.java_auto_row": "تلقائي · جافا {ver}",
      "k.java_auto_row_unknown": "تلقائي · مش موجود",
      "k.st_mod_downloading": "بننزّل {file} • {pct}%{speed}",
      "k.st_mod_file": "مود",
      "k.st_speed": " • {speed} م.ب/ث",
      "k.prep_dl_java": "بننزّل جافا {ver}",
      "k.prep_dl_java_long": "بننزّل جافا {ver} - ده بيحصل مرة واحدة وممكن ياخد كام دقيقة",
      "k.prep_dl_files": "بننزّل الملفات",
      "k.prep_dl_files_long": "بننزّل ملفات ماينكرافت - لسه شغال",
      "k.prep_working_long": "بيشتغل: {step} - لسه شغال",
      "k.prep_unpack_java": "بيفك ضغط جافا {ver}",
      "k.prep_setup_fabric": "بيجهّز فابريك لـ {ver}",
      "k.prep_java": "جافا {ver}",
      "k.prep_looking_java": "بيدوّر على جافا",
      "k.prep_checking_assets": "بيفحص ملفات اللعبة",
      "k.prep_checking_files": "بيفحص الملفات",
      "k.prep_dl_fabric": "بننزّل مكتبات فابريك",
      "k.p_preparing": "بيتجهّز...",
      "k.mods_suffix": " مود",
      "k.mods_count": "{shown} من {total} مود · {on} شغال",
      "dialog.profile.version": "إصدار ماينكرافت",
      "dialog.cancel": "إلغاء",
      "dialog.profile.name_ph": "عالمي في السيرفايفل",
      "k.p_stalled": "واقف على {step} - مفيش تقدم من {secs} ثانية. افتح اللوج.",
      "k.p_assets": "بننزّل الملفات {pct}%",
      "k.p_working": "بيشتغل",
      "k.p_java": "بننزّل جافا {ver}{pct}",
      "k.p_starting": "بشغّل ماينكرافت {ver}",
      "k.p_running": "اللعبة شغالة",
      "k.p_failed": "اللعبة ما اشتغلتش",
      "k.p_failed_log": "اللعبة ما اشتغلتش - شوف اللوج",
      "k.t_running": "ماينكرافت شغالة.",
      "k.t_stopped_job": "وقفت الشغل اللي كان شغال.",
      "k.t_nothing_running": "مفيش حاجة كانت شغالة.",
      "k.t_menu_copied": "APEX Menu اتنقل لـ {name}.",
      "k.t_menu_updated": "APEX Menu اتحدّث في {name}.",
      "k.t_menu_current": "APEX Menu محدّث خلاص في {name}.",
      "k.t_files_added": "ضفت {n} ملف مود لـ {ver}.",
      "k.t_no_jars_added": "مفيش ملفات .jar اتضافت.",
      "k.t_gfx_fps_backup": "الجرافيكس اتظبط للـ FPS. الـ options.txt القديم اتحفظ باسم {name}",
      "k.t_gfx_fps_new": "الجرافيكس اتظبط للـ FPS في options.txt جديد.",
      "k.t_updated_mods": "حدّثت {n} مود{failed}.",
      "k.t_update_none": "مفيش حاجة اتحدّثت.",
      "k.t_update_failed_tail": "، {n} فشل",
      "k.st_downloading": "بننزّل {n} ملف ({speed} م.ب/ث) • {pct}%",
      "k.st_java": "جافا {ver}: {what}{mb}",
      "k.st_java_downloading": "بننزّل",
      "k.st_java_preparing": "بيتجهّز",
      "k.st_launch_failed": "اللعبة ما اشتغلتش: {why}",
      "k.st_no_version": "اللعبة ما اشتغلتش: مفيش إصدار ماينكرافت مختار.",
      "k.store_off": "اللانشر مش قادر يحفظ إعداداتك في الجلسة دي: برنامج تاني على الجهاز واخد المنفذ اللي بيحفظ فيه اسمك ولغتك. اقفل البرنامج التاني وأعد فتح اللانشر.",
      "k.pf_need_title": "محتاج بروفايل قبل ما تنزّل مود",
      "k.loader_note": "البروفايل ده فانيلا (Vanilla)، يعني مفيش لودر فيه يشغّل المودات. لما نحوّله فابريك المود هيشتغل، وإصدار ماينكرافت هيفضل {ver} زي ما هو.",
      "k.loader_convert": "حوّله لفابريك ونزّل",
      "k.loader_cannot_check": "اللانشر مش قادر يتأكد من فابريك للإصدار ده دلوقتي.",
      "k.loader_none": "إصدار {ver} مالوش فابريك، فالبروفايل ده مش هينفع فيه مودات. اختار إصدار ليه فابريك من شريط الإصدار.",
      "k.loader_nearest": "إصدار {ver} مالوش فابريك. أقرب إصدارات ليها فابريك: {list}",
      "k.loader_switch_to": "حوّله لـ {ver}",
      "k.loader_could_not_save": "البروفايل ما اتحفظش: {why}",
      "k.lib_needs_loader": "البروفايل اللي مختاره فانيلا (Vanilla)، يعني مش هيعرف يشغّل مودات. اضغط تثبيت على أي مود واللانشر هيعرض عليك تحويل البروفايل لفابريك الأول.",
      "k.mod_versions": "المود ده متاح لإصدارات: {list}",
      "k.mod_no_version": "مفيش ملف للمود ده يناسب إصدار ماينكرافت واللودر دول.",
      "k.pf_need_note": "البروفايل هو الفولدر اللي المودات بتتحط فيه، فمحتاجين واحد قبل أول مود.",
      "k.pf_need_create": "اعمله ونزّل",
      "k.st_installed": "تم تثبيت {ver} - جاهز للعب",
      "k.st_ready": "جاهز للعب",
      "k.st_running": "ماينكرافت شغالة",
      "k.st_starting": "بشغّل ماينكرافت {ver}",
      "k.st_starting_short": "بيبدأ...",
      "k.t_add_needs_desktop": "إضافة ملفات المودات محتاجة تطبيق الديسكتوب.",
      "k.t_added_perf": "ضفت {n} مود أداء لـ {name}.",
      "k.t_all_newest": "كل المودات المثبتة محدّثة خلاص على {ver} (اتفحص {n}).",
      "k.t_cleared_downloads": "شلت التحميلات اللي خلصت من اللستة ({left} لسه شغالين).",
      "k.t_could_not_add": "ما قدرتش أضيف الملف: {why}",
      "k.t_could_not_check": "ما قدرتش أفحص: {why}",
      "k.t_could_not_install": "ما قدرتش أثبّت: {why}",
      "k.t_could_not_optimize": "ما قدرتش أحسّن الأداء: {why}",
      "k.t_could_not_read_profiles": "ما قدرتش أقرا لستة البروفايلات: {why}",
      "k.t_could_not_save_profile": "ما قدرتش أحفظ البروفايل ده: {why}",
      "k.t_profile_created": "اتعمل بروفايل {name} - بيبدأ بمجلد مودات فاضي.",
      "k.f_name_short": "اكتب اسم للبروفايل (حرفين على الأقل).",
      "k.f_pick_version": "اختار إصدار ماينكرافت.",
      "k.t_could_not_stop": "ما قدرتش أوقف: {why}",
      "k.t_export_failed": "التصدير ما كملش: {why}",
      "k.t_exported": "صدّرت {n} ملف ({mb} ميجا) في {path}",
      "k.t_import_failed": "الاستيراد ما كملش: {why}",
      "k.t_imported": "استوردت {name} - بعدّل لستة البروفايلات.",
      "k.t_install_failed": "التثبيت ما كملش: {why}",
      "k.t_installed_unverified": "ماينكرافت {ver} اتثبتت، بس فيه ملفات ما قدرناش نتأكد منها. اضغط PLAY، والتفاصيل في اللوج.",
      "k.t_installed_verified": "ماينكرافت {ver} اتثبتت، وكل ملف اتأكدنا منه بالهاش.",
      "k.t_java_saved": "مسار الجافا اتحفظ.",
      "k.t_joining": "بدخل {name} - العنوان اتحط في الكليبورد كمان.",
      "k.t_launch_failed": "اللعبة ما اشتغلتش: {why}",
      "k.t_loaded": "فابريك حمّلت {n} مود.",
      "k.t_menu_copy_failed": "ما قدرتش أنقل APEX Menu: {why}",
      "k.t_menu_not_copied": "APEX Menu ما اتنقلش: {why}",
      "k.t_moved_copies": "نقلت {n} نسخ قديمة لمجلد mods-disabled",
      "k.t_moved_old_menu": "نقلت {n} نسخة قديمة من APEX Menu لمجلد mods-disabled",
      "k.t_ms_cleared": "معرّف مايكروسوفت اتمسح.",
      "k.t_ms_saved": "معرّف مايكروسوفت اتحفظ.",
      "k.t_needs_desktop": "ده محتاج تطبيق الديسكتوب.",
      "k.t_needs_desktop_downloads": "التحميل محتاج تطبيق الديسكتوب.",
      "k.t_no_reason": "مفيش سبب مذكور",
      "k.t_nothing_checked": "ما قدرناش نفحص حاجة في {ver}، فالنتيجة دي مش مضمونة. جرّب تاني.",
      "k.t_pick_profile": "اختار بروفايل الأول.",
      "k.t_profile_not_remembered": "البروفايل ده مش هيتذكر: {why}",
      "k.t_project_created": "اتعمل مشروع جديد: {name} ({id})",
      "k.t_ram": "اللعبة هتاخد {gb} جيجا رام.",
      "k.t_removed": "اتشال: {name}.",
      "k.t_saved": "اتحفظ: {name}.",
      "k.t_signed_in": "دخلت باسم {name}",
      "k.t_stalled": "ماينكرافت مش بتتحرك من {s} ثانية. السبب في اللوج.",
      "k.t_unknown_reason": "سبب غير معروف",
      "k.t_update_cancelled": "التحديث اتلغى.",
      "k.t_update_failed": "التحديث ما كملش: {why}",
}
  };

  // One source of copy: the card reads the same string table as everything
  // else, so a fix in STRINGS reaches the screen.
  var SLIDES = [
    { key: "news.body" },
    { key: "news.slide2" },
    { key: "news.slide3" }
  ];

  var state = { lang: "en", slide: 0, route: "mods", version: "" };

  /* every dynamic string goes through the same table as the markup */
  // one translator for the whole app: it reads the language off the document,
  // which is what the screen is actually showing, and it is on window so every
  // scope (the mods screen included) uses the same table
  window.STRINGS = STRINGS;
  window.T = function (key, fallback) {
    var lang = document.documentElement.lang === "ar" ? "ar" : "en";
    var table = (window.STRINGS && (window.STRINGS[lang] || window.STRINGS.en)) || {};
    return table[key] || fallback || key;
  };
  // A sentence with values in it: the words are translated, the values are not.
  // {n} {speed} {pct} {ver} {name} stay exactly as the launcher got them - a
  // version, a count, a file name and a reason from the OS are not translatable.
  window.fill = function (s, vars) {
    Object.keys(vars || {}).forEach(function (k) { s = s.split("{" + k + "}").join(String(vars[k])); });
    return s;
  };


  /* One version number for the whole app: whatever the installed build is. */
  function paintVersion() {
    var bridge = window.apexDesktop;
    if (!bridge || !bridge.appVersion) return;
    bridge.appVersion().then(function (res) {
      var v = (res && (res.version || (res.value && res.value.version))) || "";
      if (!v) return;
      ["about-version", "about-version-row", "apex-ver-label", "apex-ver-foot"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.textContent = id === "apex-ver-label" ? "v" + v : (id === "apex-ver-foot" ? "v" + v : v);
      });
    }).catch(function () {});
  }
  document.addEventListener("DOMContentLoaded", paintVersion);
  paintVersion();

  function $(id) { return document.getElementById(id); }

  function applyLanguage(lang) {
    state.lang = lang;
    var html = document.documentElement;
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    var table = STRINGS[lang];
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n-placeholder]"), function (el) {
      var pk = el.getAttribute("data-i18n-placeholder");
      if (table[pk]) el.setAttribute("placeholder", table[pk]);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-i18n]"), function (el) {
      var key = el.getAttribute("data-i18n");
      if (!table[key]) return;
      // A button can hold an icon next to its label: swap only the text so the
      // svg stays where it is.
      var hasElement = false;
      for (var i = 0; i < el.childNodes.length; i += 1) {
        if (el.childNodes[i].nodeType === 1) { hasElement = true; break; }
      }
      if (!hasElement) { el.textContent = table[key]; return; }
      for (var j = el.childNodes.length - 1; j >= 0; j -= 1) {
        var node = el.childNodes[j];
        if (node.nodeType === 3 && node.nodeValue.trim()) { node.nodeValue = " " + table[key]; return; }
      }
      el.appendChild(document.createTextNode(table[key]));
    });
    try { localStorage.setItem("apex.lang", lang); } catch (e) {}
    var langBtn = $("lang-toggle");
    if (langBtn) langBtn.textContent = lang === "ar" ? "English" : "العربية";
    var sel = document.getElementById("settings-language");
    if (sel) sel.value = lang;
    renderSlide(state.slide);
    document.dispatchEvent(new CustomEvent("apex:language", { detail: { lang: lang } }));
    if (window.ApexRefreshPerf) window.ApexRefreshPerf();
    // Anything painted once at load keeps the language it was painted in. Repaint
    // the screen he is on, so a live switch does not leave English in an Arabic UI.
    var here0 = document.body.getAttribute("data-route");
    if (here0) document.dispatchEvent(new CustomEvent("apex:route", { detail: { route: here0 } }));
  }

  function renderSlide(index) {
    var list = SLIDES.map(function (sl) { return { body: T(sl.key, "") }; });
    state.slide = (index + list.length) % list.length;
    $("news-card").setAttribute("data-slide", String(state.slide));
    $("news-text").textContent = list[state.slide].body;
    Array.prototype.forEach.call(document.querySelectorAll(".thumb"), function (thumb) {
      var on = Number(thumb.getAttribute("data-slide")) === state.slide;
      thumb.classList.toggle("is-active", on);
      thumb.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function setRoute(route) {
    state.route = route;
    document.body.setAttribute("data-route", route);
    $("stage").setAttribute("data-screen", route);
    Array.prototype.forEach.call(document.querySelectorAll(".view"), function (view) {
      view.hidden = view.getAttribute("data-view") !== route;
    });
    Array.prototype.forEach.call(document.querySelectorAll(".nav-item"), function (item) {
      var on = item.getAttribute("data-route") === route;
      item.classList.toggle("is-active", on);
      if (on) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
    // every status line is written by whoever knows the real numbers
    var view = document.querySelector('.view[data-view="' + route + '"]');
    if (view) {
      view.classList.remove("anim-in");
      void view.offsetWidth;
      view.classList.add("anim-in");
    }
    document.dispatchEvent(new CustomEvent("apex:route", { detail: { route: route } }));
  }
  window.ApexSetRoute = setRoute;

  // The one writer for the status line. Every caller comes through here, so the
  // pill's visibility is decided here too and not in the callers: the mod
  // download set its text through this function and left the pill display:none,
  // so the line had the words and the screen showed nothing. An empty status
  // hides the pill, because an empty one still drew its dark rounded box.
  function setStatus(text, state_) {
    var el = document.getElementById("status-text");
    if (el) el.textContent = text;
    var pill = document.getElementById("status-pill");
    if (pill) {
      pill.hidden = !String(text || "").trim();
      pill.setAttribute("data-state", state_ || "ready");
    }
  }

  // The HUD belongs to the in-game client, which has its own HUD OVERLAYS tab.
  // The launcher no longer carries a switch for it, so there is nothing here.

  document.addEventListener("click", function (event) {

    // only the sidebar navigates: body carries data-route too, and matching it
    // here swallowed every other click (tabs, filters, thumbnails)
    var nav = event.target.closest(".nav-item[data-route]");
    if (nav) { setRoute(nav.getAttribute("data-route")); return; }

    var seg = event.target.closest(".seg");
    if (seg) {
      Array.prototype.forEach.call(seg.parentNode.children, function (b) { b.classList.remove("is-active"); });
      seg.classList.add("is-active");
      filterMods();
      return;
    }

    var tab = event.target.closest(".settings-tab");
    if (tab) {
      Array.prototype.forEach.call(document.querySelectorAll(".settings-tab"), function (b) { b.classList.remove("is-active"); });
      tab.classList.add("is-active");
      showSettingsGroup(tab.getAttribute("data-settings"));
      return;
    }

    var toggle = event.target.closest(".toggle");
    if (toggle) {
      var on = !toggle.classList.contains("is-on");
      toggle.classList.toggle("is-on", on);
      toggle.setAttribute("aria-pressed", on ? "true" : "false");
      return;
    }

    var thumb = event.target.closest(".thumb");
    if (thumb) { renderSlide(Number(thumb.getAttribute("data-slide"))); return; }

    var action = event.target.closest("[data-action]");
    if (!action) return;
    switch (action.getAttribute("data-action")) {
      case "toggle-language": applyLanguage(state.lang === "ar" ? "en" : "ar"); break;
      case "news-prev": renderSlide(state.slide - 1); break;
      case "news-next": renderSlide(state.slide + 1); break;
      case "play":
        if (window.ApexEngine) window.ApexEngine.play();
        break;
      case "account":
        if (window.ApexEngine) window.ApexEngine.openAccount();
        break;
    }
  });

  function filterMods() {
    var seg = document.querySelector("#mods-filter .seg.is-active");
    var mode = seg ? seg.getAttribute("data-filter") : "all";
    Array.prototype.forEach.call(document.querySelectorAll(".mod-card"), function (card) {
      var on = card.getAttribute("data-state") !== "off";
      card.hidden = !(mode === "all" || (mode === "on" && on) || (mode === "off" && !on));
    });
  }

  function showSettingsGroup(group) {
    Array.prototype.forEach.call(document.querySelectorAll(".setting"), function (row) {
      row.hidden = row.getAttribute("data-group") !== group;
    });
  }

  var langSelect = document.getElementById("settings-language");
  if (langSelect) {
    langSelect.addEventListener("change", function (e) { applyLanguage(e.target.value); });
  }

  $("version-select").addEventListener("change", function (event) {
    state.version = event.target.value;
    document.dispatchEvent(new CustomEvent("apex:version", { detail: { version: state.version } }));
  });

  document.addEventListener("keydown", function (event) {
    if (event.altKey && (event.key === "l" || event.key === "L")) {
      applyLanguage(state.lang === "ar" ? "en" : "ar");
    }
  });

  window.ApexUI = {
    state: state,
    setRoute: setRoute,
    setLanguage: applyLanguage,
    setStatus: setStatus,
    setSlide: renderSlide
  };

  document.addEventListener("apex:ready", function () {});

  var savedLang = null;
  try { savedLang = localStorage.getItem("apex.lang"); } catch (e) {}
  // English first, whatever the operating system is set to. An Arabic Windows used to
  // open in Arabic on first run; he asked for English on the first screen, with Arabic
  // still one click away in Settings, so the saved pick is the only thing that decides
  // it now.
  var nav = "";
  try { nav = (navigator.languages && navigator.languages[0]) || navigator.language || ""; } catch (e) {}
  var wanted = savedLang === "ar" || savedLang === "en" ? savedLang : "en";
  if (/[?&]lang=ar\b/.test(window.location.search)) wanted = "ar";
  else if (/[?&]lang=en\b/.test(window.location.search)) wanted = "en";
  try { console.log('[apex-lang] navigator=' + nav + ' saved=' + savedLang + ' -> ' + wanted); } catch (e) {}
  applyLanguage(wanted);
  // the launcher could not take its own port, so nothing it stores this session
  // will be there next time: say it on screen, in the interface language, rather
  // than let a half-reset launcher look like it simply forgot who he is
  function storeBarText() {
    return T("k.store_off", "اللانشر مش قادر يحفظ إعداداتك في الجلسة دي: برنامج تاني على الجهاز واخد المنفذ اللي بيحفظ فيه اسمك ولغتك. اقفل البرنامج التاني وأعد فتح اللانشر.") +
      '<span dir="ltr" style="display:block;font-size:11.5px;opacity:.85;margin-top:2px">' +
      T("k.store_off_en", "This session cannot keep your settings: another program is using the port Apex Client saves your name and language on. Close it and reopen the launcher.") +
      '</span>';
  }

  if (/[?&]nostore=1/.test(window.location.search)) {
    var storeBar = document.getElementById("store-bar");
    var storeText = document.getElementById("store-text");
    if (storeBar) {
      // both languages, Arabic first: this is the one screen where the language
      // may be exactly what was lost, so it cannot depend on the UI language
      if (storeText) storeText.innerHTML = storeBarText();
      storeBar.hidden = false;
    }
  }

  var screen = (window.location.search.match(/[?&]screen=([a-z-]+)/) || [])[1];
  showSettingsGroup("general");
  filterMods();
  var ROUTE_ALIAS = { mods: "installed-mods", servers: "servers", "download-mods": "download-mods" };
  if (screen) setRoute(ROUTE_ALIAS[screen] || screen);

  // ---------------------------------------------------------- engine wiring
  var dialog = document.getElementById("account-dialog");
  if (dialog && window.ApexEngine) {
    document.getElementById("account-cancel").addEventListener("click", function () {
      window.ApexEngine.closeAccount();
    });
    var signOutBtn = document.getElementById("account-signout");
    if (signOutBtn) signOutBtn.addEventListener("click", function () {
      var acc = window.ApexEngine && window.ApexEngine.account ? window.ApexEngine.account() : null;
      var wasMs = acc && acc.type === "msa";
      var finish = function () {
        window.ApexEngine.signOut();
        window.ApexEngine.closeAccount();
        window.ApexEngine.toast(T("k.signed_out", "اتسجّل الخروج."));
      };
      // the desktop shell holds the Microsoft tokens: leaving only the page's copy
      // behind would sign the player back in on the next launch
      var auth = window.apexDesktop && window.apexDesktop.auth;
      if (wasMs && auth && auth.signOut) {
        auth.signOut().then(finish).catch(finish);
      } else {
        finish();
      }
    });
    document.getElementById("offline-signin").addEventListener("click", function () {
      var result = window.ApexEngine.signInOffline(document.getElementById("offline-name").value);
      var err = document.getElementById("offline-error");
      if (result.ok) {
        err.hidden = true;
        window.ApexEngine.closeAccount();
        window.ApexEngine.toast(fill(T("k.t_signed_in", "Signed in as {name}"), { name: result.account.name }));
      } else {
        err.textContent = result.error;
        err.hidden = false;
      }
    });
    document.getElementById("ms-signin").addEventListener("click", function () {
      var panel = document.getElementById("ms-panel");
      var codeEl = document.getElementById("ms-code");
      var statusEl = document.getElementById("ms-status");
      var errEl = document.getElementById("offline-error");
      var auth = window.apexDesktop && window.apexDesktop.auth;
      errEl.hidden = true;
      if (!auth) {
        errEl.textContent = T("k.ms_needs_desktop", "Microsoft sign-in needs the desktop app.");
        errEl.hidden = false;
        return;
      }
      if (panel) panel.hidden = false;
      if (statusEl) statusEl.textContent = T("k.ms_contacting", "Contacting Microsoft…");
      auth.begin().then(function (res) {
        if (!res || !res.ok) {
          if (codeEl) codeEl.hidden = true;
          // errors come back as {message, channel, ...}: showing the object
          // itself is how the panel used to print "[object Object]"
          var why = res && res.error ? window.ApexErrorText(res.error, T("k.ms_signin_failed", "Could not start the sign-in.")) : T("k.ms_signin_failed", "Could not start the sign-in.");
          if (statusEl) statusEl.textContent = why;
          if (errEl) { errEl.textContent = why; errEl.hidden = false; }
          return;
        }
        if (codeEl) { codeEl.hidden = false; codeEl.textContent = res.userCode; }
        if (statusEl) statusEl.textContent = T("k.ms_waiting", "Waiting for you to finish in the browser…");
        auth.open(res.verificationUri);
      }).catch(function (err) {
        // no catch here meant a rejected auth:begin left the panel on
        // T("k.ms_contacting", "Contacting Microsoft…") for ever, which is the dead state this panel
        // was rebuilt to stop showing
        var why = window.ApexErrorText(err, T("k.ms_signin_failed", "Could not start the sign-in."));
        if (statusEl) statusEl.textContent = why;
        if (errEl) { errEl.textContent = why; errEl.hidden = false; }
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") window.ApexEngine.closeAccount();
    });
  }

  var mem = document.getElementById("settings-memory");
  if (mem && window.ApexEngine) {
    mem.value = window.ApexEngine.state.settings.memory;
    mem.addEventListener("change", function () {
      window.ApexEngine.state.settings.memory = mem.value;
      window.ApexEngine.save();
    });
  }


  // ============================================================ game screens
  var HUD_CFG_KEY = "apex.hud.cfg";
  var HUD_DEFAULTS = {
    fps:     { on: true, size: 100, opacity: 100, x: null, y: null },
    keys:    { on: true, size: 62,  opacity: 100, x: null, y: null },
    minimap: { on: true, size: 100, opacity: 100, x: null, y: null }
  };
  var hudCfg = (function () {
    try { return Object.assign({}, HUD_DEFAULTS, JSON.parse(localStorage.getItem(HUD_CFG_KEY) || "{}")); }
    catch (e) { return JSON.parse(JSON.stringify(HUD_DEFAULTS)); }
  })();
  function hudEls() {
    return {
      fps: document.querySelector(".hud-fps"),
      keys: document.querySelector(".hud-keys"),
      minimap: document.querySelector(".hud-minimap")
    };
  }
  function applyHudCfg() {
    var els = hudEls();
    Object.keys(els).forEach(function (k) {
      var el = els[k], cfg = hudCfg[k] || HUD_DEFAULTS[k];
      if (!el) return;
      el.style.display = cfg.on ? "" : "none";
      el.style.opacity = cfg.opacity / 100;
      var scale = k === "keys" ? cfg.size / 62 : cfg.size / 100;
      el.style.transform = "scale(" + scale + ")";
      el.style.transformOrigin = k === "minimap" ? "top right" : "top left";
      if (cfg.x !== null && cfg.y !== null) {
        el.style.left = cfg.x + "px"; el.style.top = cfg.y + "px";
        el.style.right = "auto";
      }
    });
  }
  function saveHudCfg() { localStorage.setItem(HUD_CFG_KEY, JSON.stringify(hudCfg)); }

  var MOD_NAMES = [
    ["Just Enough Items", "12.1.0"], ["OptiFine HD", "1.21.4 HD U I1"], ["JourneyMap", "5.9.18"],
    ["Alex's Mobs", "1.22.1"], ["Biomes O' Plenty", "18.0.2"], ["Create Mod", "0.5.1"],
    ["Sodium", "0.5.8"], ["Chisel", "1.5.0"], ["Iris Shaders", "1.7.0"],
    ["Fabric API", "0.92.2"], ["AppleSkin", "2.5.1"], ["Cloth Config", "11.1.106"],
    ["Mod Menu", "7.2.2"], ["Xaero's World Map", "1.37.8"], ["Zoomify", "2.11.0"],
    ["Roughly Enough Items", "12.0.684"], ["Indium", "1.0.34"], ["Lithium", "0.14.3"],
    ["Ferrite Core", "6.0.1"], ["Krypton", "0.2.5"], ["Entity Culling", "1.6.6"],
    ["Memory Leak Fix", "1.1.5"], ["Dynamic FPS", "3.4.3"], ["Bobby", "5.1.1"]
  ];
  var modsState = MOD_NAMES.map(function (m, i) {
    return { name: m[0], version: m[1], on: i !== 6 && i !== 14 };
  });

  function renderApexMods() {
    var list = document.getElementById("ax-modlist");
    if (!list) return;
    var q = (document.getElementById("ax-mod-search").value || "").toLowerCase();
    var filterEl = document.querySelector("#ax-mod-filters .ax-filter.is-active");
    var filter = filterEl ? filterEl.getAttribute("data-filter") : "all";
    list.innerHTML = "";
    var shown = 0, onCount = 0;
    modsState.forEach(function (m) {
      if (m.on) onCount++;
      if (q && m.name.toLowerCase().indexOf(q) === -1) return;
      if (filter === "on" && !m.on) return;
      if (filter === "off" && m.on) return;
      shown++;
      var li = document.createElement("li");
      li.className = "ax-mod";
      li.innerHTML = '<img class="ax-mod-icon" alt="" src="assets/m' + ((shown % 9) + 1) + '.jpg">' +
        '<span class="ax-mod-name"></span><span class="ax-mod-meta"></span>' +
        '<button class="toggle" type="button" aria-pressed="' + m.on + '"><span></span></button>';
      li.querySelector(".ax-mod-name").textContent = m.name;
      li.querySelector(".ax-mod-meta").textContent = "v" + m.version;
      li.querySelector(".toggle").addEventListener("click", function () {
        m.on = !m.on;
        this.setAttribute("aria-pressed", m.on);
        renderApexMods();
      });
      list.appendChild(li);
    });
    var count = document.getElementById("ax-mod-count");
    if (count) count.textContent = fill(T("k.mods_count", "{shown} of {total} mods · {on} enabled"), { shown: shown, total: modsState.length, on: onCount });
  }

  function renderHudRows() {
    var host = document.getElementById("ax-hud-rows");
    if (!host) return;
    var labels = { keys: "Keystrokes", fps: "FPS counter", minimap: "Minimap & radar" };
    host.innerHTML = "";
    Object.keys(labels).forEach(function (k) {
      var cfg = hudCfg[k];
      var row = document.createElement("div");
      row.className = "ax-row";
      row.innerHTML = '<span class="ax-row-name"></span>' +
        '<label class="ax-slider">Size <input type="range" min="40" max="160" value="' + cfg.size + '"><b></b></label>' +
        '<label class="ax-slider">Opacity <input type="range" min="20" max="100" value="' + cfg.opacity + '"><b></b></label>' +
        '<button class="toggle" type="button" aria-pressed="' + cfg.on + '"><span></span></button>';
      row.querySelector(".ax-row-name").textContent = labels[k];
      var ranges = row.querySelectorAll("input[type=range]");
      var vals = row.querySelectorAll(".ax-slider b");
      vals[0].textContent = cfg.size + "%"; vals[1].textContent = cfg.opacity + "%";
      ranges[0].addEventListener("input", function () {
        cfg.size = +this.value; vals[0].textContent = cfg.size + "%"; applyHudCfg();
      });
      ranges[1].addEventListener("input", function () {
        cfg.opacity = +this.value; vals[1].textContent = cfg.opacity + "%"; applyHudCfg();
      });
      row.querySelector(".toggle").addEventListener("click", function () {
        cfg.on = !cfg.on; this.setAttribute("aria-pressed", cfg.on); applyHudCfg(); syncHudTiles();
      });
      host.appendChild(row);
    });
    syncHudTiles();
  }
  function syncHudTiles() {
    syncPreview();
    Array.prototype.forEach.call(document.querySelectorAll("#ax-hud-tiles .ax-tile"), function (t) {
      var k = t.getAttribute("data-el");
      t.classList.toggle("is-on", !!(hudCfg[k] && hudCfg[k].on));
    });
  }

  function setAxTab(name) {
    Array.prototype.forEach.call(document.querySelectorAll(".ax-tab"), function (t) {
      t.classList.toggle("is-active", t.getAttribute("data-ax-tab") === name);
    });
    var mods = document.getElementById("ax-body-mods"), hud = document.getElementById("ax-body-hud");
    if (mods) mods.hidden = name !== "mods";
    if (hud) hud.hidden = name !== "hud";
    syncPreview();
  }

  // dragging inside the preview box
  function syncPreview() {
    Array.prototype.forEach.call(document.querySelectorAll(".pv-el"), function (el) {
      var k = el.getAttribute("data-el"), cfg = hudCfg[k];
      if (!cfg) return;
      el.style.display = cfg.on ? "" : "none";
      el.style.opacity = cfg.opacity / 100;
    });
    var keys = document.querySelector(".pv-keys");
    if (keys) keys.style.transform = "scale(" + (0.42 * (hudCfg.keys.size / 62)) + ")";
  }
  (function () {
    var drag = null;
    document.addEventListener("pointerdown", function (e) {
      var el = e.target.closest(".pv-el");
      if (!el) return;
      var box = document.getElementById("ax-preview-stage").getBoundingClientRect();
      var r = el.getBoundingClientRect();
      drag = { key: el.getAttribute("data-el"), el: el, dx: e.clientX - r.left, dy: e.clientY - r.top, box: box };
      el.setPointerCapture && el.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    document.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var b = drag.box;
      var x = Math.max(0, Math.min(b.width - 30, e.clientX - drag.dx - b.left));
      var y = Math.max(0, Math.min(b.height - 20, e.clientY - drag.dy - b.top));
      drag.el.style.left = x + "px"; drag.el.style.top = y + "px";
      drag.el.style.right = "auto";
      // map preview coordinates to the real viewport
      var sx = window.innerWidth / b.width, sy = window.innerHeight / b.height;
      hudCfg[drag.key].x = Math.round(x * sx);
      hudCfg[drag.key].y = Math.round(y * sy);
      applyHudCfg();
    });
    document.addEventListener("pointerup", function () { if (drag) { saveHudCfg(); drag = null; } });
  })();

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    // a dialog closes first, and that is all Escape does while one is open
    var dialog = document.querySelector(".dialog-backdrop:not([hidden])");
    if (dialog) {
      e.preventDefault();
      dialog.hidden = true;
      return;
    }
    // then a field being typed in gives up focus, nothing else
    var active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT")) {
      e.preventDefault();
      active.blur();
      return;
    }
    // nothing else: the in-game screens live in the mod, inside the game, and the
    // launcher has no preview of them any more
  });

  document.addEventListener("click", function (e) {
    var tab = e.target.closest(".ax-tab");
    if (tab) { setAxTab(tab.getAttribute("data-ax-tab")); return; }
    var tile = e.target.closest("#ax-hud-tiles .ax-tile");
    if (tile) {
      var k = tile.getAttribute("data-el");
      hudCfg[k].on = !hudCfg[k].on;
      applyHudCfg(); renderHudRows(); return;
    }
    var f = e.target.closest("#ax-mod-filters .ax-filter");
    if (f) {
      Array.prototype.forEach.call(document.querySelectorAll("#ax-mod-filters .ax-filter"), function (b) { b.classList.remove("is-active"); });
      f.classList.add("is-active"); renderApexMods(); return;
    }
    var act = e.target.closest("[data-action]");
    if (!act) return;
    switch (act.getAttribute("data-action")) {
      case "hud-save": saveHudCfg(); break;
      case "hud-reset":
        hudCfg = JSON.parse(JSON.stringify(HUD_DEFAULTS));
        Object.keys(hudCfg).forEach(function (k) {
          var el = hudEls()[k];
          if (el) { el.style.left = ""; el.style.top = ""; el.style.right = ""; }
        });
        applyHudCfg(); renderHudRows(); saveHudCfg(); break;
      case "noop": break;
    }
  });

  document.getElementById("ax-mod-search") && document.getElementById("ax-mod-search").addEventListener("input", renderApexMods);

  document.addEventListener("apex:route", function (ev) {
    var r = ev.detail.route;
  });

  function bootGameScreens() {
    applyHudCfg();
    renderApexMods();
    renderHudRows();
    setAxTab("hud");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootGameScreens);
  else bootGameScreens();

  if (window.ApexEngine) window.ApexEngine.boot();
})();

/* An ipcRenderer.invoke rejection arrives as "Error invoking remote method
   'prefs:get': <the real message>", and some of them carry a stack. A toast is
   read by a person, so it gets the sentence and nothing else. */
// A failure can come back as a page of XML or a stack from a log. The bar gets the
// part a person can act on; the whole thing is still in launcher.log.
window.ApexShortReason = function (s) {
  var t = String(s == null ? "" : s);
  var cut = t.search(/<|\n/);
  if (cut > 0) t = t.slice(0, cut);
  t = t.replace(/\s+/g, " ").trim();
  if (t.length > 110) {
    var sp = t.lastIndexOf(" ", 110);
    t = t.slice(0, sp > 60 ? sp : 110).replace(/[\s:;,.-]+$/, "") + "…";
  }
  return t;
};
// The main process reports failures in English and they arrive here verbatim, so
// this one function is where they become Arabic: a pattern per sentence, with the
// version, the file name and the reason left exactly as they came.
window.APEX_ERROR_PATTERNS = [
  [/^Could not download (\d+) required file/, "k.e_dl_files", "Could not download {n} required files, so the game was not started. Check the connection and press PLAY again."],
  [/^Could not download Fabric library /, "k.e_dl_fabric", "Could not download a Fabric library, so the game was not started. Check the connection and press PLAY again."],
  [/^Fabric could not be downloaded for Minecraft /, "k.e_fabric_dl", "Fabric could not be downloaded for this version. Check the connection and press PLAY again."],
  [/^Fabric has no loader for Minecraft /, "k.e_fabric_none", "Fabric has no build for this Minecraft version."],
  [/^Java (\S+) download failed/, "k.e_java_dl", "Java {ver} could not be downloaded. Press PLAY to try again."],
  [/^Java (\S+) could not be unpacked/, "k.e_java_unpack", "Java {ver} could not be unpacked. Press PLAY to try again."],
  [/^Java (\S+) unpacked but has no bin folder/, "k.e_java_nobin", "Java {ver} was unpacked but has no bin folder. Press PLAY to try again."],
  [/^Java (\S+) was installed but its java executable is missing/, "k.e_java_noexe", "Java {ver} was installed but its executable is missing. Press PLAY to try again."],
  [/^Java was not found at /, "k.e_java_missing", "The Java this version needs was not found. Let the launcher download one, or pick one in Settings."],
  [/^Minecraft (\S+) needs Java (\d+)/, "k.e_java_old", "This Minecraft version needs Java {need}, and the launcher found an older one. Press PLAY and the launcher will get it."],
  [/^Unknown version: /, "k.e_version_unknown", "That Minecraft version is not one Mojang publishes."],
  [/^A game is already running/, "k.e_game_running", "A game is already running. Close it, or use Forget the running game in Settings."],
  [/^This launch has no profile/, "k.e_no_profile", "There is no profile to start. Pick one and press PLAY again."],
  [/^There is no profile yet/, "k.e_no_profile_mods", "There is no profile yet, so there is no mods folder. Create a profile first."],
  [/^The downloaded file did not match its checksum/, "k.e_checksum", "The downloaded file did not match its checksum, so it was deleted. Try again."],
  [/^Uninstall is only available on Windows/, "k.e_uninstall_os", "Uninstall only works on Windows."],
  [/^Windows has no uninstall entry/, "k.e_uninstall_none", "Windows has no uninstall entry for Apex Client."],
  [/^Give the project a name/, "k.e_project_name", "Give the project a name (at least 2 characters)."],
  [/^No file matches /, "k.e_no_file", "There is no file for that loader and version."],
  [/^That does not look like an Azure application/, "k.e_azure", "That does not look like an Azure application id."]
];
window.ApexErrorText = function (e, fallback) {
  var m = e && e.message ? String(e.message) : String(e == null ? "" : e);
  m = m.replace(/^Error invoking remote method '[^']*':\s*/i, "").replace(/^Error:\s*/i, "");
  m = m.split("\n")[0].trim();
  if (document.documentElement.lang === "ar") {
    for (var i = 0; i < window.APEX_ERROR_PATTERNS.length; i += 1) {
      var hit = m.match(window.APEX_ERROR_PATTERNS[i][0]);
      if (hit) {
        var args = { ver: hit[1] || "", n: hit[1] || "", need: hit[2] || "" };
        return window.fill(T(window.APEX_ERROR_PATTERNS[i][1], window.APEX_ERROR_PATTERNS[i][2]), args);
      }
    }
  }
  return m || fallback || T("k.err_no_reason_short", "the launcher did not say why");
};
/* ============================================================ desktop bridge
   In the Electron app window.apexDesktop exists; in a plain browser it does not,
   and everything below is skipped so the web build keeps its static screens. */
(function () {
  if (!window.apexDesktop) return;

  var files = new Map();      // label -> {state, percent, bytes}
  var listEl = document.getElementById("dl-list");
  var bigPct = document.querySelector(".dl-big-pct");
  var bigFill = document.querySelector(".dl-big-track i");
  var bigMeta = document.querySelector(".dl-big-meta");
  var bigEta = document.querySelector(".dl-big-eta");
  var bigTitle = document.querySelector(".dl-big-title");
  var statusText = document.getElementById("status-text");
  var playBtn = document.getElementById("play-button");
  var versionSelect = document.getElementById("version-select");
  var running = false;

  function fmtBytes(b) {
    if (!b) return "0 MB";
    if (b > 1073741824) return (b / 1073741824).toFixed(1) + " GB";
    return Math.round(b / 1048576) + " MB";
  }
  function fmtEta(s) {
    if (!s || !isFinite(s)) return "";
    if (s > 3600) return Math.round(s / 3600) + " hours remaining";
    if (s > 60) return Math.round(s / 60) + " minutes remaining";
    return Math.round(s) + " seconds remaining";
  }

  // Electron wraps handler failures in "Error invoking remote method 'x': Error: ..."
  // Show the part that actually explains what went wrong.
  function prettyError(err) {
    if (!err) return T("k.err_unknown", "Unknown error");
    if (typeof err === "string") return err;
    if (err.message) {
      return String(err.message)
        .replace(/^Error invoking remote method '[^']+':\s*/, "")
        .replace(/^Error invoking remote method "[^"]+":\s*/, "")
        .replace(/^Error:\s*/, "");
    }
    return String(err);
  }
  window.ApexPrettyError = prettyError;

  var unBtn = document.getElementById("about-uninstall");
  if (unBtn) {
    if (!window.apexDesktop || !window.apexDesktop.uninstall) unBtn.hidden = true;
    unBtn.addEventListener("click", function (e) {
      e.preventDefault();
      if (!window.confirm(T("k.uninstall_confirm", "Uninstall Apex Client? Your Minecraft data and mods are not touched."))) return;
      window.apexDesktop.uninstall().then(function (res) {
        if (!res || !res.ok) alert(prettyError(res && res.error));
      }).catch(function (err) { alert(prettyError(err)); });
    });
  }

  // PLAY answers at once now; this only speaks up if nothing happens for a minute
  // The old 60s "Still preparing" note is gone: the button itself shows the
  // step, and the launcher logs a stall with the exact step after 15s.
  // PLAY answers at once and the button carries the step, so this only speaks up
  // when nothing has moved for a long time. It used to be an empty function called
  // from eight places: a launch that went quiet stayed quiet for ever.
  var wdTimer = null;
  var wdLast = 0;
  var wdPercent = null;
  // "Start fullscreen" was the only toggle in the app with no handler: it looked
  // like a switch and saved nothing. It saves, it paints, and it travels with the
  // launch, where the launcher writes it into options.txt.
  function paintFullscreen() {
    var btn = document.querySelector('[data-action="toggle-setting"]');
    if (!btn) return;
    var on = false;
    try { on = localStorage.getItem("apex.fullscreen") === "1"; } catch (e) {}
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-action="toggle-setting"]') : null;
    if (!t) return;
    e.preventDefault();
    var on = t.getAttribute("aria-pressed") === "true";
    var next = !on;
    t.setAttribute("aria-pressed", next ? "true" : "false");
    try { localStorage.setItem("apex.fullscreen", next ? "1" : "0"); } catch (e2) {}
    if (window.apexDesktop && window.apexDesktop.prefs) window.apexDesktop.prefs.set({ fullscreen: next }).catch(function () {});
  }, true);
  paintFullscreen();

  function armWatchdog() {
    wdLast = Date.now();
    if (wdTimer) clearTimeout(wdTimer);
    wdTimer = setTimeout(function () {
      wdTimer = null;
      if (playState !== "working") return;
      var secs = Math.round((Date.now() - wdLast) / 1000);
      if (secs < 90) { armWatchdog(); return; }
      // say what is true: nothing has moved, here is where it stopped, the log has
      // the rest. Never a dead button with no words.
      var step = (labelEl && labelEl.textContent) ? String(labelEl.textContent) : "STARTING";
      setPlay("working", fill(T("k.p_stalled", "STILL {step} - NO PROGRESS FOR {secs}S. OPEN THE LOG."), { step: step, secs: secs }), wdPercent);
      if (window.ApexEngine && window.ApexEngine.toast) {
        window.ApexEngine.toast(fill(T("k.t_stalled", "Minecraft has not moved for {s} seconds. The log has the reason."), { s: secs }));
      }
    }, 30000);
    if (wdTimer && wdTimer.unref) wdTimer.unref();
  }
  window.ApexArmWatchdog = armWatchdog;
  window.ApexWatchdogTick = function (percent) { wdLast = Date.now(); wdPercent = percent; };

  // PLAY carries the progress itself: the button fills green from the left and
  // says what it is doing, so the eye never has to leave it.
  var playEl = document.getElementById("play-button");
  var fillEl = document.getElementById("play-fill");
  var labelEl = document.getElementById("play-label");
  var playState = "idle";

  function setPlay(state, text, percent) {
    playState = state;
    if (!playEl) return;
    playEl.classList.toggle("is-working", state === "working");
    playEl.classList.toggle("is-failed", state === "failed");
    playEl.classList.toggle("is-running", state === "running");
    if (state === "running") {
      if (labelEl) labelEl.textContent = text || T("k.p_running", "GAME RUNNING");
      if (fillEl) { fillEl.style.width = "0%"; fillEl.classList.remove("is-indeterminate"); }
      playEl.disabled = true;
      return;
    }
    if (state === "idle") {
      if (labelEl) labelEl.textContent = "";
      if (fillEl) { fillEl.style.width = "0%"; fillEl.classList.remove("is-indeterminate"); }
      playEl.disabled = false;
      return;
    }
    if (state === "failed") {
      if (labelEl) labelEl.textContent = text || T("k.p_failed_log", "Launch failed - see LOG");
      if (fillEl) { fillEl.style.width = "100%"; fillEl.classList.remove("is-indeterminate"); }
      playEl.disabled = false;      // a second click retries
      return;
    }
    // working
    playEl.disabled = true;
    if (labelEl) labelEl.textContent = text || "Preparing...";
    if (fillEl) {
      var known = typeof percent === "number" && isFinite(percent);
      fillEl.classList.toggle("is-indeterminate", !known);
      fillEl.style.width = (known ? Math.max(3, Math.min(100, percent)) : 12) + "%";
    }
  }
  window.ApexSetPlay = setPlay;

  // his own night scene, cropped from his screenshot; home-default.jpg is still on disk
  var DEFAULT_BG = "assets/home-night.jpg";
  function applyBackground(dataUrl) {
    var value = dataUrl ? 'url("' + dataUrl + '")' : 'url("' + DEFAULT_BG + '")';
    document.documentElement.style.setProperty("--home-bg", value);
    // a small picture blown up past 2x shows its pixels: soften it a touch
    var probe = new Image();
    probe.onload = function () {
      var scale = window.innerWidth / probe.naturalWidth;
      var hero = document.getElementById("hero");
      if (hero) hero.classList.toggle("is-soft", scale > 2);
    };
    probe.src = dataUrl || DEFAULT_BG;
  }
  window.ApexApplyBackground = applyBackground;

  // Electron has no window.prompt - it throws "prompt() is not supported" - so any
  // control that used it did nothing at all. This asks the same question with the
  // launcher's own dialog and resolves with the text, or null when cancelled.
  function askText(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var back = document.createElement("div");
      back.className = "dialog-backdrop";
      back.innerHTML =
        '<div class="dialog" role="dialog" aria-modal="true">' +
          '<h2 class="dialog-title"></h2>' +
          '<p class="dialog-note"></p>' +
          '<label class="dialog-label" for="ask-input"></label>' +
          '<input class="search" id="ask-input" type="text" autocomplete="off" spellcheck="false">' +
          '<div class="dialog-actions">' +
            '<button class="btn btn-quiet" type="button" data-ask="cancel"></button>' +
            '<button class="btn btn-primary" type="button" data-ask="ok"></button>' +
          '</div>' +
        '</div>';
      back.querySelector(".dialog-title").textContent = opts.title || "";
      var noteEl = back.querySelector(".dialog-note");
      if (opts.note) noteEl.textContent = opts.note; else noteEl.remove();
      back.querySelector(".dialog-label").textContent = opts.label || "";
      var input = back.querySelector("input");
      input.value = opts.value || "";
      back.querySelector('[data-ask="cancel"]').textContent = opts.cancelText || "Cancel";
      back.querySelector('[data-ask="ok"]').textContent = opts.okText || "Save";
      var done = false;
      function finish(v) {
        if (done) return;
        done = true;
        document.removeEventListener("keydown", onKey, true);
        back.remove();
        resolve(v);
      }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); finish(null); }
        else if (e.key === "Enter") { e.preventDefault(); finish(input.value); }
      }
      back.querySelector('[data-ask="cancel"]').addEventListener("click", function () { finish(null); });
      back.querySelector('[data-ask="ok"]').addEventListener("click", function () { finish(input.value); });
      back.addEventListener("click", function (e) { if (e.target === back) finish(null); });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(back);
      setTimeout(function () { input.focus(); input.select(); }, 30);
    });
  }
  window.ApexAskText = askText;

  // ------------------------------------------------- the night scene moves
  // His own picture, unchanged, in three copies that each show one band of it:
  // the sky with its stars, the clouds, and the treeline. They sit exactly on top
  // of the base image and move by fractions of a percent at different speeds, so
  // the scene breathes without anything being redrawn or replaced. If the system
  // asks for reduced motion the existing global rule stops all of it.
  function buildNightLayers() {
    var hero = document.getElementById("hero");
    if (!hero || hero.querySelector(".night-layer")) return;
    ["stars", "clouds", "trees"].forEach(function (name) {
      var d = document.createElement("div");
      d.className = "night-layer night-" + name;
      d.setAttribute("aria-hidden", "true");
      hero.appendChild(d);
    });
    // a minimised or background window should not be animating anything
    var still = function () { document.documentElement.classList.toggle("is-idle", document.hidden); };
    document.addEventListener("visibilitychange", still);
    still();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { Sound.warm(); Sound.arm(); buildNightLayers(); });
  } else { Sound.warm(); Sound.arm(); buildNightLayers(); }

  // ---------------------------------------------------------------- sound
  // Two short, quiet files bundled with the app: a tick when the pointer lands on
  // something you can press, and a slightly lower one when you press it. The levels
  // are the in-game menu's own (a very quiet high tick, a quiet click) so the window
  // and the menu sound like the same product.
  var Sound = (function () {
    var files = { hover: "assets/sound/hover.wav", click: "assets/sound/click.wav" };
    var levels = { hover: 0.06, click: 0.22 };
    var cache = {};
    var lastHoverAt = 0;
    var lastHoverEl = null;
    var stats = { hover: 0, click: 0, failed: 0 };
    function load(name) {
      if (cache[name]) return cache[name];
      try {
        var a = new Audio(files[name]);
        a.preload = "auto";
        a.volume = levels[name];
        cache[name] = a;
        return a;
      } catch (e) { stats.failed++; return null; }
    }
    function play(name) {
      var a = load(name);
      if (!a) return;
      try {
        // a fresh element per play so two quick presses do not cut each other off
        var inst = a.cloneNode();
        inst.volume = levels[name];
        var p = inst.play();
        if (p && p.catch) p.catch(function () { stats.failed++; });
        stats[name]++;
      } catch (e) { stats.failed++; }
    }
    // one listener for the whole window: every control that exists now or is drawn
    // later is covered, and nothing has to remember to call this
    var HOT = 'button, .nav-item, .card, .toggle, .row, .mc, .dc, .thumb, .dl-row, .server-row, .tab, .v3-tab, [role="button"], a[href]';
    function arm() {
      document.addEventListener("pointerover", function (e) {
        var el = e.target && e.target.closest ? e.target.closest(HOT) : null;
        if (!el || el === lastHoverEl) return;
        if (el.disabled || el.getAttribute("aria-disabled") === "true") return;
        lastHoverEl = el;
        var now = Date.now();
        if (now - lastHoverAt < 45) return;
        lastHoverAt = now;
        play("hover");
      }, true);
      document.addEventListener("pointerout", function (e) {
        var el = e.target && e.target.closest ? e.target.closest(HOT) : null;
        if (el && el === lastHoverEl) lastHoverEl = null;
      }, true);
      document.addEventListener("pointerdown", function (e) {
        var el = e.target && e.target.closest ? e.target.closest(HOT) : null;
        if (!el) return;
        if (el.disabled || el.getAttribute("aria-disabled") === "true") return;
        play("click");
      }, true);
    }
    return { arm: arm, stats: stats, play: play, warm: function () { load("hover"); load("click"); } };
  })();
  window.ApexSound = Sound;



  var bgBtn = document.getElementById("change-background");
  if (bgBtn) {
    if (!window.apexDesktop || !window.apexDesktop.background) bgBtn.hidden = true;
    bgBtn.addEventListener("click", function (e) {
      e.preventDefault();
      window.apexDesktop.background.pick().then(function (res) {
        if (res && res.ok) { applyBackground(res.dataUrl); }
        else if (res && !res.canceled) { alert(prettyError(res.error)); }
      }).catch(function (err) { alert(prettyError(err)); });
    });
  }
  var resetBtn = document.getElementById("reset-background");
  if (resetBtn) {
    if (!window.apexDesktop || !window.apexDesktop.background) resetBtn.hidden = true;
    resetBtn.addEventListener("click", function (e) {
      e.preventDefault();
      window.apexDesktop.background.reset().then(function () { applyBackground(null); }).catch(function (err) { alert(prettyError(err)); });
    });
  }
  if (window.apexDesktop.background) {
    window.apexDesktop.background.get().then(function (res) {
      if (res && res.ok && res.dataUrl) applyBackground(res.dataUrl);
      else applyBackground(null);
    }).catch(function () { applyBackground(null); });
  } else {
    applyBackground(null);
  }
  if (window.apexDesktop.appVersion) {
    window.apexDesktop.appVersion().then(function (res) {
      if (!res || !res.ok) return;
      var v = document.getElementById("about-version");
      if (v) v.textContent = res.version;
      var r = document.getElementById("about-runtime");
      if (r) r.textContent = "Electron " + res.electron + " · Chromium " + res.chrome;
    }).catch(function () {});
  }

  var logBtn = document.getElementById("open-log");
  if (logBtn) {
    logBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (window.apexDesktop && window.apexDesktop.log) window.apexDesktop.log.open();
    }, true);
  }

  var ICON = "assets/dl-i-grass.jpg";
  function timeLabel(ts) {
    if (!ts) return "";
    try {
      return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch (e) { return ""; }
  }

  function rowHtml(f) {
    var done = f.state === "done";
    var ico = done
      ? '<svg class="dl-st-ico" width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="6.3" fill="#3fae4a"/><path d="M4.1 7.2l2 2 3.7-4.2" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg class="dl-st-ico" width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5.9" stroke="#8a8a96" stroke-width="1.5" fill="none" opacity=".45"/><path d="M7 1.1a5.9 5.9 0 0 1 5.9 5.9" stroke="#d5d5de" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>';
    var status = done ? "Completed" + (f.finishedAt ? " · " + timeLabel(f.finishedAt) : "") : "Downloading... " + Math.round(f.percent || 0) + "%";
    var detail = done ? "" : (f.speed ? Math.round(f.speed / 1024) + " KB/s" : "");
    return '<li class="dl-row"><img class="dl-ico" src="' + ICON + '" alt="">' +
      '<span class="dl-name">' + window.esc(f.label) + '</span>' +
      '<span class="dl-status ' + (done ? "is-done" : "is-down") + '">' + ico + status + '</span>' +
      '<span class="dl-detail">' + detail + '</span>' +
      (done ? '<button class="dl-play" type="button">PLAY</button>' : '') + '</li>';
  }

  var dlFilter = "all";
  function updatePills() {
    var box = document.getElementById("dl-pills");
    if (!box) return;
    var all = Array.from(files.values());
    var down = all.filter(function (f) { return f.state !== "done"; }).length;
    var done = all.filter(function (f) { return f.state === "done"; }).length;
    var labels = { all: "All", downloading: "Downloading", done: "Completed" };
    var counts = { all: all.length, downloading: down, done: done };
    Array.prototype.forEach.call(box.querySelectorAll("[data-dl-filter]"), function (b) {
      var k = b.getAttribute("data-dl-filter");
      b.textContent = labels[k] + (counts[k] ? " (" + counts[k] + ")" : "");
      b.classList.toggle("is-active", k === dlFilter);
    });
    var empty = document.getElementById("dl-empty");
    if (empty) empty.hidden = all.length > 0;
  }

  function renderList() {
    if (!listEl) return;
    var arr = Array.from(files.values()).filter(function (f) {
      if (dlFilter === "all") return true;
      return dlFilter === "done" ? f.state === "done" : f.state !== "done";
    }).slice(-14).reverse();
    listEl.innerHTML = arr.map(rowHtml).join("");
    updatePills();
  }
  window.ApexDl = {
    render: renderList,
    clearFinished: function () {
      var kept = 0;
      Array.from(files.keys()).forEach(function (k) {
        if (files.get(k).state === "done") files.delete(k); else kept += 1;
      });
      renderList();
      return kept;
    },
    setFilter: function (f) { dlFilter = f; renderList(); }
  };

  function setStatus(text, state) {
    window.ApexStatusText = text;
    if (statusText) statusText.textContent = text;
    // the pill has one owner: ApexUI.setStatus decides whether it is visible, so
    // no caller can set a status and leave the pill invisible behind it
    if (window.ApexUI && window.ApexUI.setStatus) window.ApexUI.setStatus(text, state);
  }

  window.apexDesktop.onProgress(function (p) {
    if (p.phase === "download") {
      if (window.ApexArmWatchdog) window.ApexArmWatchdog();
      if (p.label && p.label !== "starting" && p.label !== "done") {
        var f = files.get(p.label) || { label: p.label };
        f.state = "downloading";
        f.percent = p.percent;
        f.speed = p.speed;
        files.set(p.label, f);
        renderList();
      }
      if (p.label === "done") {
        files.forEach(function (f) { f.state = "done"; f.finishedAt = Date.now(); f.percent = 100; f.speed = 0; });
        renderList();
      }
      var big = document.getElementById("dl-big");
      if (big) big.hidden = false;
      if (bigFill) bigFill.style.width = Math.min(100, p.percent || 0) + "%";
      if (bigPct) bigPct.textContent = Math.round(p.percent || 0) + "%";
      if (bigTitle) bigTitle.textContent = "Minecraft " + (versionSelect ? versionSelect.value : "");
      if (bigMeta) bigMeta.textContent = (p.speed ? Math.round(p.speed / 1048576 * 10) / 10 + " MB/s • " : "") + fmtBytes(p.done) + " / " + fmtBytes(p.total);
      if (bigEta) bigEta.textContent = fmtEta(p.eta);
      setStatus(fill(T("k.st_downloading", "Downloading {n} files ({speed} MB/s) • {pct}%"), { n: (p.files || 0), speed: Math.round((p.speed || 0) / 1048576 * 10) / 10, pct: Math.round(p.percent || 0) }), "downloading");
      if (setPlay) setPlay("working", fill(T("k.p_assets", "Downloading assets {pct}%"), { pct: Math.round(p.percent || 0) }), p.percent);
    } else if (p.phase === "prep") {
      // every launch step reports itself, so the button never sits still.
      // A step that is quietly downloading a Java runtime used to reach the
      // button as "Still working: downloading done (226s)" - a counter with no
      // explanation, which on a first launch looks like nothing is happening.
      if (window.ApexArmWatchdog) window.ApexArmWatchdog();
      var raw = String(p.label || "");
      var step = String(p.step || "");
      var plain = raw;
      var short = raw;
      var mv;
      // The launcher reports each step in its own words; every one of them has a
      // sentence here, and the version or number in it stays as it came.
      if (/^still working/i.test(raw)) {
        if (/java/i.test(step)) {
          var jv = (step.match(/java\s+(\d+)/i) || [])[1] || "";
          short = fill(T("k.prep_dl_java", "Downloading Java {ver}"), { ver: jv });
          plain = fill(T("k.prep_dl_java_long", "Downloading Java {ver} - this happens once, it can take a few minutes"), { ver: jv });
        } else if (/download/i.test(step)) {
          short = T("k.prep_dl_files", "Downloading files");
          plain = T("k.prep_dl_files_long", "Downloading Minecraft files - still going");
        } else {
          short = T("k.p_working", "Working");
          plain = fill(T("k.prep_working_long", "Working: {step} - still going"), { step: step.replace(/^downloading /, "") });
        }
      } else if ((mv = raw.match(/^Unpacking Java\s+(\S+)/))) {
        short = plain = fill(T("k.prep_unpack_java", "Unpacking Java {ver}"), { ver: mv[1] });
      } else if ((mv = raw.match(/^Downloading Java\s+(\S+)/))) {
        short = plain = fill(T("k.prep_dl_java", "Downloading Java {ver}"), { ver: mv[1] });
      } else if ((mv = raw.match(/^Setting up Fabric for\s+(\S+)/))) {
        short = plain = fill(T("k.prep_setup_fabric", "Setting up Fabric for {ver}"), { ver: mv[1] });
      } else if ((mv = raw.match(/^Java\s+(\S+)/))) {
        short = plain = fill(T("k.prep_java", "Java {ver}"), { ver: mv[1] });
      } else if (/^Looking for Java/i.test(raw)) {
        short = plain = T("k.prep_looking_java", "Looking for Java");
      } else if (/^Checking assets/i.test(raw)) {
        short = plain = T("k.prep_checking_assets", "Checking assets");
      } else if (/^Checking files/i.test(raw)) {
        short = plain = T("k.prep_checking_files", "Checking files");
      } else if (/^Downloading Fabric libraries/i.test(raw)) {
        short = plain = T("k.prep_dl_fabric", "Downloading Fabric libraries");
      } else if (!raw) {
        short = plain = T("k.p_preparing", "Preparing...");
      }
      // the button is a button: it keeps a short label, and the sentence that
      // explains the wait goes on the status line above it where it has room
      if (setPlay) setPlay("working", short.length > 26 ? T("k.p_working", "Working") : short, null);
      setStatus(plain, "downloading");
      if (window.ApexDesktopNote) window.ApexDesktopNote(plain);
    } else if (p.phase === "java") {
      var mb = p.done ? " (" + Math.round(p.done / 1048576) + " MB" + (p.total ? " / " + Math.round(p.total / 1048576) + " MB" : "") + ")" : "";
      if (window.ApexArmWatchdog) window.ApexArmWatchdog();
      // the Java version comes from the launcher's own label, not from the table:
      // 26.x needs a different Java than 1.21.1, and a number written into the
      // string said 21 on a screen that was downloading 25.
      var need = p.required || (String(p.label || "").match(/(\d+)/) || [])[1] || "";
      var javaWhat = p.label ? T("k.st_java_downloading", "downloading") : T("k.st_java_preparing", "preparing");
      setStatus(fill(T("k.st_java", "Java {ver}: {what}{mb}"), { ver: need, what: javaWhat, mb: mb }), "downloading");
      if (setPlay) setPlay("working", fill(T("k.p_java", "Downloading Java {ver}{pct}"), { ver: need, pct: p.percent ? " " + Math.round(p.percent) + "%" : "" }), p.percent);
    } else if (p.phase === "launching") {
      if (window.ApexArmWatchdog) window.ApexArmWatchdog();
      // the picker holds "profile:<id>" when a profile is active: printing that
      // in the bar named a folder instead of a version
      var startVer = versionSelect ? String(versionSelect.value || "") : "";
      if (startVer.indexOf("profile:") === 0) {
        var ap = window.ApexProfile && window.ApexProfile.active ? window.ApexProfile.active() : null;
        startVer = ap ? ap.version : "";
      }
      setStatus(fill(T("k.st_starting", "Starting Minecraft {ver}"), { ver: startVer }), "running");
      // the command is out, the game is not up yet: the bar stops just short of
      // the end and waits for the window, instead of filling to 100% and then
      // snapping away a second later (that snap was the flash)
      // the picker can be empty (a profile with no version yet); the launcher's
      // own label always carried the id, so fall back to the id in it
      var startName = startVer || (String(p.label || "").match(/([0-9][\w.+-]*)$/) || [])[1] || "";
      if (setPlay) setPlay("working", fill(T("k.p_starting", "Starting Minecraft {ver}"), { ver: startName }), 92);
    } else if (p.phase === "mods") {
      window.ApexModsLoaded = p.count;
      var chipEl = document.getElementById("profile-chip");
      if (chipEl) chipEl.setAttribute("data-mods", String(p.count));
      if (window.ApexEngine) window.ApexEngine.toast(fill(T("k.t_loaded", "Fabric loaded {n} mods."), { n: p.count }));
    } else if (p.phase === "running") {
      running = true;
      if (window.ApexArmWatchdog) window.ApexArmWatchdog();
      setStatus(T("k.st_running", "Minecraft is running"), "running");
      if (setPlay) setPlay("running", T("k.p_running", "GAME RUNNING"));
      // a failure shown a moment ago is not true any more: the window is up, so
      // the red state and its message are cleared rather than left standing
      if (playEl) playEl.title = "";
      var toastEl = document.getElementById("toast");
      if (toastEl) { toastEl.hidden = true; toastEl.textContent = ""; }
      if (window.ApexEngine && window.ApexEngine.toast) {
        window.ApexEngine.toast(T("k.t_running", "Minecraft is running."));
      }
    } else if (p.phase === "installed") {
      // an Install is not a launch. It used to end on the download sentence and
      // the launcher's stall watch kept saying "still working" afterwards, so a
      // version could be installed with the button still reading "Downloading
      // files" and no way out but a restart.
      running = false;
      files.forEach(function (f) { f.state = "done"; f.finishedAt = Date.now(); f.percent = 100; f.speed = 0; });
      renderList();
      var dlPanel = document.getElementById("dl-big");
      if (dlPanel) dlPanel.hidden = true;
      setStatus(fill(T("k.st_installed", "Installed {ver} - ready to play"), { ver: p.versionId || (versionSelect ? String(versionSelect.value || "") : "") }), "ready");
      if (setPlay) setPlay("idle");
    } else if (p.phase === "exited") {
      running = false;
      setStatus(T("k.st_ready", "Ready to play"), "ready");
      if (setPlay) setPlay("idle");
    } else if (p.phase === "error") {
      running = false;
      if (window.ApexArmWatchdog) window.ApexArmWatchdog();
      // main.js sets label to err.message, so this is the one sentence he sees
      // when the game will not start: it goes through the same filter as every
      // other error, not straight onto the bar
      var why = window.ApexShortReason(window.ApexErrorText(p && p.label, "Launch failed"));
      if (p && p.reason === "closed-early") {
        // the game died seconds after starting. The sentence names what happened and
        // only adds a detail when there is one - it used to end in a bare colon
        var codeTxt = (p.exitCode === null || p.exitCode === undefined) ? "" : fill(T("k.exit_code", " (exit code {code})"), { code: p.exitCode });
        // the detail is a line of the game's own log, which arrives as log4j XML.
        // A player gets the sentence; the raw line stays in the log file named on it.
        var detail = String(p.why || "")
          .replace(/<[^>]*>/g, " ")
          .replace(/\[CDATA\[/g, " ")
          .replace(/\]\]/g, " ")
          .replace(/\[STDOUT\]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        detail = detail.replace(/^[\/\s]+|[\/\s]+$/g, "");
        // a detail with no words in it says nothing: the sentence ends without it
        if (!/[A-Za-z\u0600-\u06FF]/.test(detail)) detail = "";
        if (detail.length > 120) detail = detail.slice(0, 120) + "…";
        why = T("k.closed_early", "ماينكرافت قفل بعد ما بدأ") + codeTxt + (detail ? ": " + detail : "");
      }
      if (p && p.code === "game-unproven") {
        // the pid and the reason stay in launcher.log; this is what a player reads
        why = T("k.game_unproven", "A game may still be running from an earlier session and this PC would not say enough about it to be sure. Close Minecraft, or use Forget the running game in Settings, then press PLAY again.");
      }
      setStatus(fill(T("k.st_launch_failed", "Launch failed: {why}"), { why: why }), "error");
      if (setPlay) setPlay("failed", T("k.p_failed", "Launch failed"));
      // the reason belongs on the screen, not only in the log: the button keeps
      // it as a tooltip and it is said out loud once, in the interface language
      if (playEl) playEl.title = why;
      if (window.ApexEngine) window.ApexEngine.toast(why);
    }
  });

  var barVersions = null;
  document.addEventListener("apex:language", function () {
    if (!versionSelect || !barVersions) return;
    Array.prototype.forEach.call(versionSelect.options, function (o) {
      if (String(o.value).indexOf("profile:") === 0) return;
      var v = barVersions.filter(function (x) { return x.id === o.value; })[0];
      var snap = v ? v.type !== "release" : /^Snapshot/.test(o.textContent);
      o.textContent = (snap ? T("k.snapshot", "Snapshot") : T("k.release", "Release")) + " " + o.value;
    });
  });
  window.apexDesktop.versionsList().then(function (data) {
    if (!versionSelect || !data || !data.versions) return;
    barVersions = data.versions;
    // the newest release, from the API, is the only honest fallback: a typed
    // "1.21.4" can name a version that is not installed or does not exist
    if (data.latest && data.latest.release) window.__apexLatest = data.latest.release;
    var releases = data.versions.filter(function (v) { return v.type === "release"; }).slice(0, 25);
    versionSelect.innerHTML = releases.map(function (v) {
      return '<option value="' + v.id + '"' + (v.id === data.latest.release ? " selected" : "") + ">" + T("k.release", "Release") + " " + v.id + "</option>";
    }).join("");
    if (window.ApexSetVersion) window.ApexSetVersion(versionSelect.value);
  }).catch(function () {});

  if (versionSelect) {
    versionSelect.addEventListener("change", function () {
      var v = String(versionSelect.value || "");
      if (v.indexOf("profile:") === 0) {
        document.dispatchEvent(new CustomEvent("apex:profile-changed", { detail: { id: v.slice(8) } }));
      } else {
        // Leaving the profile has to stick: clear it before the version is set,
        // or the picker snaps back to the profile on the next repaint.
        document.dispatchEvent(new CustomEvent("apex:profile-cleared", { detail: { version: v } }));
        if (window.ApexSetVersion) window.ApexSetVersion(v);
      }
    });
  }

  if (playBtn) {
    playBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (running) return;
      var name = "Player";
      try {
        var raw = localStorage.getItem("apex.launcher.v1");
        if (raw) { var st = JSON.parse(raw); if (st && st.account && st.account.name) name = st.account.name; }
      } catch (err) {}
      running = true;
      setStatus(T("k.st_starting_short", "Starting..."), "running");
      if (window.ApexSetPlay) window.ApexSetPlay("working", "Preparing...", null);
      armWatchdog();
      var memMb = parseInt(localStorage.getItem("apex.memoryMb") || "0", 10);
      if (!memMb) {
        // 4 GB was a promise a 2 GB laptop cannot keep. The default is the same
        // plan the settings screen shows, from the machine's real total.
        var t0 = window.__apexTotalMb || 0;
        var g0 = Math.max(1, Math.floor(t0 / 1024));
        var shown0 = Math.round(t0 / 1024 * 10) / 10;
        var max0 = g0 <= 3 ? Math.max(1, g0) : Math.min(8, g0 - 2);
        var pick0 = g0 <= 3 ? Math.max(1, Math.min(max0, Math.floor((shown0 || g0) * 0.6)))
                            : Math.min(max0, Math.max(2, Math.round(g0 / 2)));
        memMb = pick0 * 1024;
      }
      var fullscreenPref = null;
      try { var fsv = localStorage.getItem("apex.fullscreen"); if (fsv === "1") fullscreenPref = true; else if (fsv === "0") fullscreenPref = false; } catch (e0) {}
      // a stored value from a bigger machine (or a hand-edited one) is clamped to
      // what this machine can hold before it is handed to the JVM. apexMemoryPlan
      // is not in scope here - calling it threw and the launch died silently at
      // "Preparing...", so the plan saved by the settings screen is used instead.
      var totalNow = window.__apexTotalMb || 0;
      var planNow = window.__apexMemPlan || null;
      var capGb = planNow ? planNow.maxGb : (totalNow ? Math.max(1, Math.floor(totalNow / 1024)) : 0);
      if (capGb && memMb > capGb * 1024) memMb = capGb * 1024;
      var joinTo = window.ApexJoinServer || null;
      window.ApexJoinServer = null;
      // A launch with no profile asked the launcher for a version and nothing
      // else: it started VANILLA, so no mod (APEX Menu included) was ever loaded,
      // while the bar above the button said Fabric. ensureForLaunch settles the
      // profile from what the screen shows BEFORE the launch is asked for.
      var profNow = window.ApexProfile && window.ApexProfile.active ? window.ApexProfile.active() : null;
      // ensureForLaunch answers with a promise: it may have to wait for the
      // stored profiles to arrive before it can say which profile this is.
      var profReady = profNow ? Promise.resolve(profNow)
        : (window.ApexProfile && window.ApexProfile.ensureForLaunch
            ? window.ApexProfile.ensureForLaunch(versionSelect ? versionSelect.value : (window.__apexLatest || ""))
            : Promise.resolve(null));
      profReady.then(function (prof) {
        if (!prof) {
          running = false;
          setStatus(T("k.st_no_version", "Launch failed: no Minecraft version is selected."), "error");
          if (window.ApexSetPlay) window.ApexSetPlay("failed", "Launch failed - see LOG");
          return null;
        }
        return window.apexDesktop.launch({
          versionId: prof.version,
          username: name, memoryMb: memMb, server: joinTo, fullscreen: fullscreenPref,
          profile: { id: prof.id, name: prof.name, version: prof.version, loader: prof.loader }
        });
      })
        .then(function (res) {
          if (!res) return;
          if (res && res.ok && res.state === "starting") { armWatchdog(); }
          if (!res || res.ok === false) {
            running = false;
            var msg = res && res.error ? prettyError(res.error) : T("k.err_no_reason", "The launcher did not report a reason.");
            setStatus(fill(T("k.st_launch_failed", "Launch failed: {why}"), { why: msg }), "error");
            if (window.ApexSetPlay) window.ApexSetPlay("failed", "Launch failed - see LOG");
            if (window.ApexEngine) {
        var where = window.__apexLogPath || "%APPDATA%\\ApexClient\\logs\\launcher.log";
        window.ApexEngine.toast(fill(T("k.t_launch_failed", "Launch failed: {why}"), { why: msg }));
      }
          }
        })
        .catch(function (err) {
          running = false;
          var msg = prettyError(err);
          setStatus(fill(T("k.st_launch_failed", "Launch failed: {why}"), { why: msg }), "error");
          if (window.ApexSetPlay) window.ApexSetPlay("failed", "Launch failed - see LOG");
          if (window.ApexEngine) window.ApexEngine.toast(fill(T("k.t_launch_failed", "Launch failed: {why}"), { why: msg }));
        });
    }, true);
  }
})();

/* ============================================================ modrinth bridge
   Download Mods and Installed Mods read from Modrinth and from the mods folder
   on disk. Only runs inside the Electron app. */
(function () {
  if (!window.apexDesktop || !window.apexDesktop.mods) return;

  var grid = document.getElementById("dm-grid");
  var installedGrid = document.querySelector(".mc-grid");
  var search = document.getElementById("mods-search");
  var pills = document.getElementById("dm-pills");
  var versionSelect = document.getElementById("version-select");
  var state = {
    query: "", category: "all", sort: "downloads", loader: "fabric", gameVersion: "",
    projectType: "mod", offset: 0, loading: false, ended: false, cache: {}, reqSeq: 0
  };

  function profileId() {
    var p = window.ApexProfile && window.ApexProfile.active();
    if (p) return p.id;
    // The picker still knows which profile the user chose even when the
    // profile module has not resolved an active one yet. Installs must land in
    // that profile's own mods folder, never in the shared one.
    var v = versionSelect ? String(versionSelect.value || "") : "";
    if (v.indexOf("profile:") === 0) return v.slice(8);
    return null;
  }
  // A picker entry can be "profile:<id>". That is an id, never a game
  // version: passing it to Modrinth searches for a version that cannot exist.
  function resolveVersionValue(v) {
    if (!v) return "";
    if (String(v).indexOf("profile:") !== 0) return String(v);
    var id = String(v).slice(8);
    var list = (window.ApexProfile && window.ApexProfile.list) ? window.ApexProfile.list() : [];
    for (var i = 0; i < list.length; i += 1) if (list[i].id === id) return list[i].version || "";
    return "";
  }
  function currentVersion() {
    var p = window.ApexProfile && window.ApexProfile.active();
    if (p) return p.version;
    return resolveVersionValue(state.gameVersion) || resolveVersionValue(versionSelect ? versionSelect.value : "") || window.__apexLatest || "";
  }
  function currentLoader() {
    var p = window.ApexProfile && window.ApexProfile.active();
    // a profile with no loader is not a Fabric profile: falling through to the
    // library's dropdown made INSTALL write a Fabric jar into a vanilla profile,
    // where nothing can load it - the card said INSTALLED and the game had no mod
    if (p) return p.loader || "";
    return state.loader || "fabric";
  }

  // ---- the Minecraft / loader / sort pills are real selects -----------------
  var dmVersion = document.getElementById("dm-version-select");
  var dmLoader = document.getElementById("dm-loader-select");
  var dmSort = document.getElementById("dm-sort-select");

  window.ApexSetVersion = function (v) {
    if (!v) return;
    syncVersionSelects(v);
    if (dmVersion) dmVersion.value = v;
  };

  function syncVersionSelects(v) {
    state.gameVersion = v;
    if (!versionSelect) return;
    // when a profile is active the profile is the single source of truth: the
    // picker shows it, so it can never disagree with the header or launch
    // a different version than the one the header names
    var active = window.ApexProfile && window.ApexProfile.active ? window.ApexProfile.active() : null;
    var want = active ? "profile:" + active.id : (state.activeId ? "profile:" + state.activeId : null);
    var hasProfileOption = false, selectedProfileOption = null;
    for (var j = 0; j < versionSelect.options.length; j += 1) {
      var val = versionSelect.options[j].value;
      if (val.indexOf("profile:") === 0) {
        hasProfileOption = true;
        if (versionSelect.options[j].selected) selectedProfileOption = val;
      }
    }
    if (hasProfileOption) {
      var keep = want || selectedProfileOption;
      if (keep) { versionSelect.value = keep; return; }
    }
    // the bottom picker only lists the newest releases: add the chosen one if it
    // is missing, otherwise the select shows blank
    var found = false;
    for (var i = 0; i < versionSelect.options.length; i += 1) {
      if (versionSelect.options[i].value === v) { found = true; break; }
    }
    if (!found) {
      var opt = document.createElement("option");
      opt.value = v; opt.textContent = T("k.release", "Release") + " " + v;
      versionSelect.appendChild(opt);
    }
    versionSelect.value = v;
  }

  // The library opens on the version of the profile he is playing. The dropdown
  // stays so he can look at another version on purpose; nothing here is baked in.
  var dmVersionsLoaded = null;
  var dmFallbackAllowed = false;
  setTimeout(function () { dmFallbackAllowed = true; populateDmVersions(); }, 2500);
  function populateDmVersions() {
    if (!dmVersion) return Promise.resolve();
    if (!dmVersionsLoaded) {
      dmVersionsLoaded = window.apexDesktop.versionsList().then(function (data) {
        return (data && data.versions) || [];
      }).catch(function () { return []; });
    }
    return dmVersionsLoaded.then(function (versions) {
      // nothing is painted until we know which profile is active, so the box can
      // never show a version that is not his. If there is genuinely no profile,
      // the newest release is the honest default and we say so by showing it.
      var activeProfile = window.ApexProfile && window.ApexProfile.active();
      // only the profile, or the newest release when there is no profile at all.
      // Never the bottom picker: with a profile selected it holds "profile:<id>".
      var cur = activeProfile && activeProfile.version ? activeProfile.version : null;
      if (!cur && dmFallbackAllowed) {
        var firstRelease = versions.filter(function (x) { return x.type === "release"; })[0];
        cur = firstRelease ? firstRelease.id : null;
      }
      if (!cur) return;
      var releases = versions.filter(function (x) { return x.type === "release"; }).slice(0, 40);
      if (cur && !releases.some(function (x) { return x.id === cur; })) releases.unshift({ id: cur });
      dmVersion.innerHTML = releases.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === cur ? " selected" : "") + ">" + x.id + "</option>";
      }).join("");
      if (cur) dmVersion.value = cur;
    });
  }
  window.ApexRefreshModFilters = populateDmVersions;

  if (dmVersion) {
    dmVersion.addEventListener("change", function () { syncVersionSelects(dmVersion.value); state.cache = {}; loadMods(true); });
  }
  if (dmLoader) {
    dmLoader.addEventListener("change", function () { state.loader = dmLoader.value; state.cache = {}; loadMods(true); });
  }
  if (dmSort) {
    dmSort.addEventListener("change", function () { state.sort = dmSort.value; state.cache = {}; loadMods(true); });
  }
  populateDmVersions();
  // the views are re-rendered on every route change, so the filter is refilled
  // whenever the library is the screen being shown
  window.addEventListener('load', populateDmVersions);
  document.addEventListener("apex:route", function (e) {
    if (e && e.detail && e.detail.route === "download-mods") populateDmVersions();
  });
  document.addEventListener("apex:profile", function () {
    var p = window.ApexProfile && window.ApexProfile.active();
    if (!p) return;
    if (dmVersion && p.version) { dmVersion.value = p.version; syncVersionSelects(p.version); }
    populateDmVersions();
  });

  function fmtDownloads(n) {
    if (!n) return "0";
    if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
    if (n >= 1e6) return Math.round(n / 1e6) + "M";
    if (n >= 1e3) return Math.round(n / 1e3) + "K";
    return String(n);
  }

  // Everything in a card comes from the Modrinth API or from a file name, not
  // from him. This window's preload can launch, uninstall and install, so a
  // crafted title must never become markup.
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(u) {
    var v = String(u || "");
    return /^https?:\/\//i.test(v) ? esc(v) : "";
  }

  function cardHtml(h) {
    var done = state.installed.has(h.slug) || state.installed.has(h.id);
    var icon = h.icon
      ? '<img class="dc-thumb" src="' + safeUrl(h.icon) + '" alt="" referrerpolicy="no-referrer">'
      : '<span class="dc-thumb dc-thumb-empty"></span>';
    return '<article class="dc" data-project="' + esc(h.id) + '">' +
      '<span class="dc-plate">' + icon + '</span>' +
      '<h3 class="dc-title" title="' + esc(h.title) + '">' + esc(h.title) + '</h3>' +
      '<p class="dc-line dc-line1"><span class="dc-ver">' + esc(h.versions[0] || "") + '</span><span class="dc-author">' + esc(String(h.author || "").split(",")[0].slice(0, 13)) + '</span></p>' +
      '<p class="dc-line dc-line2">' + fmtDownloads(h.downloads) + ' ' + T("k.downloads_word", "Downloads") + '</p>' +
      '<p class="dc-line dc-line3">' + esc((h.categories || []).slice(0, 2).join(" / ")) + ' • ' + esc(currentVersion()) + '</p>' +
      '<button class="dc-cta ' + (done ? "is-installed" : "is-get") + '" type="button" data-install="' + esc(h.id) + '">' +
      (done ? "✓ " + T("k.installed", "INSTALLED") : "↓ " + T("k.install", "INSTALL")) + '</button>' +
      '<p class="dc-desc">' + esc(h.description || "") + '</p>' +
      '</article>';
  }

  // Two lines, then a real ellipsis. -webkit-line-clamp does not paint one on
  // an absolutely positioned box here, so fit the words ourselves.
  function clampDescs() {
    Array.prototype.forEach.call(document.querySelectorAll("#dm-grid .dc-desc"), function (el) {
      var full = el.getAttribute("data-full");
      if (full === null) { el.setAttribute("data-full", el.textContent); full = el.textContent; }
      el.textContent = full;
      if (el.scrollHeight <= el.clientHeight + 1) return;
      var words = full.split(" ");
      while (words.length > 1 && el.scrollHeight > el.clientHeight + 1) {
        words.pop();
        el.textContent = words.join(" ").replace(/[,;:.\s]+$/, "") + "\u2026";
      }
    });
  }
  function render(hits) {
    if (!grid) return;
    // A picker change from another screen must not keep appending cards to a
    // grid nobody is looking at.
    if (document.body.getAttribute("data-route") !== "download-mods") return;
    grid.innerHTML = hits.length ? hits.map(cardHtml).join("")
      : '<p style="grid-column:1/-1;color:#9a9aa5;font:400 13px/1 var(--ui-font);padding:18px 4px">No mods matched.</p>';
    // the grid can still be hidden at paint time, so fit after layout
    setTimeout(clampDescs, 50);
    setTimeout(clampDescs, 400);
  }

  function refreshInstalled() {
    return window.apexDesktop.mods.list({ gameVersion: currentVersion(), profileId: profileId() }).then(function (res) {
      state.installed = new Set((res.mods || []).map(function (m) { return m.id; }).filter(Boolean));
      return res.mods || [];
    });
  }

  var moreEl = document.getElementById("dm-more");
  var moreText = document.getElementById("dm-more-text");
  var PAGE = 20;

  function cacheKey(offset) {
    return [state.projectType, state.query, state.loader, currentVersion(), state.category, state.sort, offset].join("|");
  }

  function setMore(kind) {
    if (!moreEl) return;
    if (kind === "hidden") { moreEl.hidden = true; return; }
    moreEl.hidden = false;
    if (kind === "loading") { moreEl.className = "dm-more is-loading"; moreText.textContent = T("k.loading_more", "Loading more…"); }
    else if (kind === "end") { moreEl.className = "dm-more is-end"; moreText.textContent = T("k.end_of_results", "End of results"); }
    else if (kind === "error") {
      moreEl.className = "dm-more is-error";
      moreText.innerHTML = T("k.modrinth_down", T("k.modrinth_unreachable", "Could not reach Modrinth.")) + ' <button class="btn btn-quiet" id="dm-retry" type="button">' + T("k.try_again", "Try again") + '</button>';
    }
  }

  function fetchPage(offset) {
    var key = cacheKey(offset);
    if (state.cache[key]) return Promise.resolve(state.cache[key]);
    return window.apexDesktop.mods.search({
      query: state.query, loader: currentLoader(), gameVersion: currentVersion(),
      category: state.category, sort: state.sort, limit: PAGE, offset: offset,
      projectType: state.projectType
    }).then(function (res) {
      if (res && res.ok) state.cache[key] = res;
      return res;
    });
  }

  function loadMods(reset) {
    if (!grid) return;
    // a tab switch made while a load is in flight used to be dropped here, and the
    // answer for the OLD tab then painted under the NEW tab: the Mods tab showed
    // modpacks with INSTALL buttons. Every load now carries a number, and only the
    // newest one may paint.
    if (state.loading && !reset) return;
    if (document.body.getAttribute("data-route") !== "download-mods") return;
    if (!currentLoader()) {
      // listing Fabric results under a vanilla profile is how a mod gets
      // installed where nothing can load it
      grid.innerHTML = '<p style="grid-column:1/-1;color:#9a9aa5;font:400 13px/20px var(--ui-font);padding:18px 4px">' +
        T("k.lib_needs_loader", "The selected profile is vanilla, so it cannot run mods. Press INSTALL on any mod and the launcher offers to convert the profile to Fabric first.") + '</p>';
      setMore("hidden");
      return;
    }
    if (reset) { state.offset = 0; state.ended = false; grid.innerHTML = ""; }
    var seq = ++state.reqSeq;
    state.loading = true;
    setMore("loading");
    refreshInstalled().then(function () {
      return fetchPage(state.offset);
    }).then(function (res) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      if (!res || !res.ok) { setMore("error"); return; }
      var hits = res.hits || [];
      if (!hits.length && state.offset === 0) {
        grid.innerHTML = '<p style="grid-column:1/-1;color:#9a9aa5;font:400 13px/1 var(--ui-font);padding:18px 4px">' + T("k.no_results_here_try_another_tab_or_version", "No results here. Try another tab or version.") + '</p>';
        setMore("hidden");
        return;
      }
      grid.insertAdjacentHTML("beforeend", hits.map(cardHtml).join(""));
      setTimeout(clampDescs, 30);
      state.offset += hits.length;
      state.ended = !hits.length || state.offset >= (res.total || 0);
      setMore(state.ended ? "end" : "hidden");
    }).catch(function () { if (seq !== state.reqSeq) return; state.loading = false; setMore("error"); });
  }

  function loadMore() {
    if (state.loading || state.ended) return;
    state.loading = true;
    setMore("loading");
    fetchPage(state.offset).then(function (res) {
      state.loading = false;
      if (!res || !res.ok) { setMore("error"); return; }
      var hits = res.hits || [];
      if (!hits.length) { state.ended = true; setMore("end"); return; }
      grid.insertAdjacentHTML("beforeend", hits.map(cardHtml).join(""));
      setTimeout(clampDescs, 30);
      state.offset += hits.length;
      state.ended = state.offset >= (res.total || 0);
      setMore(state.ended ? "end" : "hidden");
    }).catch(function () { state.loading = false; setMore("error"); });
  }

  var v3body = document.querySelector("#view-download-mods .v3-body");
  if (v3body) {
    v3body.addEventListener("scroll", function () {
      if (v3body.scrollTop + v3body.clientHeight > v3body.scrollHeight - 420) loadMore();
    });
  }

  document.addEventListener("click", function (e) {
    if (e.target && e.target.id === "dm-retry") { e.preventDefault(); loadMods(state.offset === 0); return; }
    var tab = e.target && e.target.closest ? e.target.closest("#dm-tabs .v3-tab") : null;
    if (tab) {
      e.preventDefault();
      Array.prototype.forEach.call(document.querySelectorAll("#dm-tabs .v3-tab"), function (b) { b.classList.remove("is-active"); });
      tab.classList.add("is-active");
      state.projectType = tab.getAttribute("data-project");
      state.cache = {};
      loadMods(true);
    }
  }, true);

  // Strings painted once at load do not follow a live language switch: the
  // status line said "Ready to play (1 of 2 mods loaded)" inside an Arabic UI.
  window.ApexRepaintStatus = function () { try { if (window.paintInstalledCount) window.paintInstalledCount(); } catch (e) {} };

  function updateCounts(list) {
    var pill = document.querySelector('#mods-filter [data-filter="on"]');
    if (pill) pill.textContent = T("k.installed", "Installed") + " (" + list.length + ")";  // the only writer
    var enabled = list.filter(function (m) { return m.enabled; }).length;
    if (document.body.getAttribute("data-route") !== "downloads") {
      var st = document.getElementById("status-text");
      if (st) st.textContent = T("k.status_ready_mods", "Ready to play ({on} of {n} mods loaded)")
        .replace("{on}", String(enabled)).replace("{n}", String(list.length));
    }
    return list;
  }

  function renderInstalled() {
    if (!installedGrid) return;
    refreshInstalled().then(function (list) {
      updateCounts(list);
      window.apexDesktop.mods.projects().then(function (pres) {
        var projects = (pres && pres.projects) || [];
        if (!projects.length) return;
        installedGrid.insertAdjacentHTML("afterbegin", projects.map(function (p) {
          return '<article class="mc is-project">' +
            '<span class="mc-thumb mc-thumb-empty" aria-hidden="true">+</span>' +
            '<h3 class="mc-title">' + esc(p.name) + '</h3>' +
            '<p class="mc-meta">' + (p.gameVersion || "") + '</p>' +
            '<p class="mc-author">' + p.loader + '</p>' +
            '<p class="mc-desc">project · ' + p.id + '</p>' +
            '<span class="mc-state">PROJECT</span>' +
            '</article>';
        }).join(""));
      }).catch(function () {});
      if (!list.length) {
        installedGrid.innerHTML = '<p class="grid-empty">' + T("k.no_mods_for_version", "No mods installed for {v} yet. Install one from Download Mods.").replace("{v}", currentVersion()) + '</p>';
        window.apexDesktop.mods.projects().then(function (pres) {
          var projects = (pres && pres.projects) || [];
          if (!projects.length) return;
          installedGrid.innerHTML = "";
          installedGrid.insertAdjacentHTML("afterbegin", projects.map(function (p) {
            return '<article class="mc is-project"><span class="mc-thumb mc-thumb-empty" aria-hidden="true">+</span>' +
              '<h3 class="mc-title">' + esc(p.name) + '</h3><p class="mc-meta">' + esc(p.gameVersion || "") + '</p>' +
              '<p class="mc-author">' + p.loader + '</p><p class="mc-desc">project · ' + p.id + '</p>' +
              '<span class="mc-state">PROJECT</span></article>';
          }).join(""));
        }).catch(function () {});
        return;
      }
      installedGrid.innerHTML = list.map(function (m) {
        var initial = String(m.name || m.file || "?").trim().charAt(0).toUpperCase() || "?";
        var tile = ["#2f6b4f", "#3a5a7a", "#6b4f8a", "#7a5a2f", "#2f6b6b", "#7a2f4f"][(String(m.name || m.id || m.file).length + initial.charCodeAt(0)) % 6];
        var thumb = m.icon
          ? '<img class="mc-thumb" src="' + m.icon + '" alt="" referrerpolicy="no-referrer">'
          : '<span class="mc-thumb mc-thumb-empty" style="background:' + tile + ';color:#eaf7ef;font:700 26px/1 var(--ui-font)" aria-hidden="true">' + initial + '</span>';
        var dupLine = "";
        if (m.count > 1) {
          var vers = (m.versions || []).map(function (v) { return "v" + (v.version || "?") + (v.enabled ? "" : " " + T("k.disabled", "DISABLED")); }).join(" · ");
          dupLine = '<p class="mc-dup">' +
            T("k.multi_copy", "{n} copies of this mod are in the folder: {v}") .replace("{n}", m.count).replace("{v}", vers) + '</p>' +
            (m.duplicate ? '<button class="btn btn-quiet mc-fixolder" type="button" data-key="' + m.key + '">' + T("k.disable_older", "Disable the older copy") + '</button>' : '');
        }
        return '<article class="mc' + (m.count > 1 ? " has-dup" : "") + '" data-state="' + (m.enabled ? "on" : "off") + '" data-file="' + (m.files && m.files[0] ? m.files[0] : "") + '" data-key="' + m.key + '">' +
          thumb +
          '<h3 class="mc-title">' + m.name + '</h3>' +
          '<p class="mc-meta">' + (m.version || "") + '</p>' +
          '<p class="mc-author">' + (m.id || "") + '</p>' +
          '<p class="mc-desc">' + ((m.files && m.files.length) ? m.files.join(", ") : "") + '</p>' + dupLine +
          '<span class="mc-state">' + (m.enabled ? T("k.enabled", "ENABLED") : T("k.disabled", "DISABLED")) + '</span>' +
          '<button class="sw ' + (m.enabled ? "is-on" : "") + '" type="button" aria-label="' + T("k.toggle_label", "Toggle") + '"><i></i></button>' +
          '</article>';
      }).join("");
    });
  }

  // ---- Create: a real project folder with a loader manifest ----------------
  var createDialog = document.getElementById("create-dialog");
  var createBtn = document.getElementById("create-mod");
  if (createBtn && createDialog) {
    var verSel = document.getElementById("new-mod-version");
    window.apexDesktop.versionsList().then(function (data) {
      if (!data || !data.versions) return;
      verSel.innerHTML = data.versions.filter(function (x) { return x.type === "release"; }).slice(0, 40)
        .map(function (x) { return '<option value="' + x.id + '">' + x.id + "</option>"; }).join("");
      verSel.value = currentVersion();
    }).catch(function () {});
    createBtn.addEventListener("click", function (e) {
      e.preventDefault();
      // same dialog as the + next to the version picker: a new profile, not a mod project
      var plus = document.getElementById("new-profile");
      if (plus) { plus.click(); return; }
      createDialog.hidden = false;
    });
    document.getElementById("create-cancel").addEventListener("click", function () { createDialog.hidden = true; });
    document.getElementById("create-confirm").addEventListener("click", function () {
      var errEl = document.getElementById("create-error");
      var payload = {
        name: document.getElementById("new-mod-name").value,
        description: document.getElementById("new-mod-desc").value,
        gameVersion: verSel.value,
        loader: document.getElementById("new-mod-loader").value
      };
      window.apexDesktop.mods.create(payload).then(function (res) {
        if (!res || !res.ok) {
          // window.prettyError is never defined - the export is ApexPrettyError -
          // so this guard was always false and this line never used a formatter
          errEl.textContent = res && res.error ? window.ApexErrorText(res.error, T("k.err_create_project", "Could not create the project.")) : T("k.err_create_project", "Could not create the project.");
          errEl.hidden = false;
          return;
        }
        createDialog.hidden = true;
        if (window.ApexEngine) window.ApexEngine.toast(fill(T("k.t_project_created", "Project created: {name} ({id})"), { name: res.project.name, id: res.project.id }));
        if (document.body.getAttribute("data-route") === "installed-mods") renderInstalled();
      }).catch(function (err) {
        // mods:create was the one handler in that block with no try/catch, so a
        // throw arrived here as a rejection and the dialog said nothing at all
        errEl.textContent = window.ApexErrorText(err, T("k.err_create_project", "Could not create the project."));
        errEl.hidden = false;
      });
    });
  }

  // The mod veil: one screen, one headline, and the steps underneath. It is the
  // only thing on screen while the game closes and comes back, so the player has
  // nothing else to read and nothing to press.
  var veil = {
    el: function () { return document.getElementById("apex-veil"); },
    title: function () { return document.getElementById("apex-veil-title"); },
    fill: function () { return document.getElementById("apex-veil-fill"); },
    step: function () { return document.getElementById("apex-veil-step"); },
    // the headline names what is happening right now: "Downloading mod" while a mod
    // is being downloaded, and "Getting the mod ready" once the game is on its way
    // back. A screen that says "downloading" while the game reopens is lying.
    show: function (key, fallback, stepKey, stepFallback) {
      var el = this.el();
      if (!el) return;
      el.hidden = false;
      el.classList.remove("is-done", "is-failed", "is-waiting");
      var t = this.title();
      if (t) t.textContent = T(key || "k.veil_title", fallback || "Downloading mod");
      this.at(6, stepKey || "k.veil_ready", stepFallback || "Getting the mod ready", false);
    },
    // takes a translation key, never a finished sentence: a literal here is how an
    // English line ends up under an Arabic headline, and he is strict about that
    at: function (pct, key, fallback, waiting) {
      var f = this.fill(); var st = this.step(); var el = this.el();
      if (f) f.style.width = Math.max(0, Math.min(100, pct)) + "%";
      if (st && key) st.textContent = T(key, fallback || "");
      if (el) el.classList.toggle("is-waiting", !!waiting);
    },
    done: function () {
      var el = this.el();
      if (!el) return;
      el.classList.add("is-done");
      setTimeout(function () { if (el) { el.hidden = true; el.classList.remove("is-done"); } }, 320);
    },
    fail: function (why) {
      var el = this.el();
      if (!el) return;
      el.hidden = false;
      el.classList.remove("is-waiting");
      el.classList.add("is-failed");
      // the headline cannot stay "Downloading mod" when the download is over and the
      // game is not back: that is the one place the screen has to tell the truth.
      // The technical reason goes to the log, not to the player.
      var t = this.title();
      if (t) t.textContent = T("k.veil_failed_title", "The game did not open");
      var st = this.step();
      if (st) st.textContent = T("k.veil_failed", "The mod is installed. Open the game again from Play.");
      if (window.apexDesktop && window.apexDesktop.log && window.apexDesktop.log.note) {
        window.apexDesktop.log.note("relaunch failed: " + String(why || "no reason reported"));
      }
    }
  };
  window.ApexVeil = veil;


  // ---------------------------------------------------------------- profiles
  // One setup per way he plays. The field list lives in docs/profiles-and-pack-code.md
  // and the pack code carries exactly that list, because a code that drops a field
  // hands a friend a different setup than the one that was shared.
  var PROFILES_KEY = "apex.profiles.v1";
  var DEFAULT_PROFILES_RAW = [
    { id: "pvp", name: "PvP & Speed Run", nameKey: "k.pf_pvp", summary: "Low render distance, particles off, minimal HUD", summaryKey: "k.pf_pvp_sub", art: "assets/card-art.jpg", memoryMb: 6144,
      versionId: "1.21.11", loader: "fabric", toggles: { g1gc: true, precompile: true, autoFreeRam: true, multiThreadedChunks: true } },
    { id: "survival", name: "Survival & Shaders", nameKey: "k.pf_survival", summary: "High render distance, Iris shaders, full HUD", summaryKey: "k.pf_survival_sub", art: "assets/d1.jpg", memoryMb: 8192,
      versionId: "1.21.11", loader: "fabric", toggles: { g1gc: true, precompile: false, autoFreeRam: true, multiThreadedChunks: true } },
    { id: "minigames", name: "Minigames / SkyWars", nameKey: "k.pf_minigames", summary: "Custom keystrokes and ping tracker, default graphics", summaryKey: "k.pf_minigames_sub", art: "assets/d2.jpg", memoryMb: 4096,
      versionId: "1.21.11", loader: "fabric", toggles: { g1gc: true, precompile: false, autoFreeRam: true, multiThreadedChunks: false } }
  ];
  var DEFAULT_PROFILES = DEFAULT_PROFILES_RAW.map(function (p) {
    return Object.assign({}, p, { memoryMb: clampMemoryForMachine(p.memoryMb) });
  });

  // A profile that asks for more memory than the machine has greets a new player
  // with a red warning about their own computer. The defaults are sized for a big
  // desktop; on a small machine they are clamped to what it can actually give.
  function clampMemoryForMachine(mb) {
    var total = Number(window.__apexTotalMb) || 0;
    if (!total) return mb;
    var ceiling = Math.max(1024, Math.floor(total * 0.6));
    return mb > total ? ceiling : mb;
  }

  function loadProfiles() {
    try {
      var raw = localStorage.getItem(PROFILES_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_PROFILES));
  }

  var profiles = loadProfiles();
  var activeProfileId = (function () {
    try { return localStorage.getItem("apex.profile.active") || profiles[0].id; } catch (e) { return profiles[0].id; }
  })();

  function saveProfiles() {
    try { localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles)); } catch (e) {}
    try { localStorage.setItem("apex.profile.active", activeProfileId); } catch (e) {}
  }

  function activeProfile() {
    for (var i = 0; i < profiles.length; i++) if (profiles[i].id === activeProfileId) return profiles[i];
    return profiles[0];
  }

  function gb(mb) { return (Math.round((mb / 1024) * 10) / 10).toFixed(1) + " GB"; }

  // The code carries the profile, it is not a fingerprint of it. A hash-shaped code
  // can only be matched against a profile that already exists on the machine, which
  // is exactly what a shared code must work without. So the profile is written into
  // the code: version, loader, memory, the four toggles and the mod list, then
  // base64url, then grouped in fours behind APEX-. Nothing about the machine, the
  // account, the world or the files goes in, because none of it is read.
  var PACK_SCHEMA = 1;

  function packPayload(profile) {
    // an array, not an object: the keys would be most of the code
    return [
      PACK_SCHEMA,
      profile.versionId,
      profile.loader,
      profile.memoryMb,
      profile.toggles.g1gc ? 1 : 0,
      profile.toggles.precompile ? 1 : 0,
      profile.toggles.autoFreeRam ? 1 : 0,
      profile.toggles.multiThreadedChunks ? 1 : 0,
      (profile.mods || []).map(function (m) { return m.projectId + "@" + (m.versionId || ""); })
    ];
  }

  // Base32, not Base64: a code gets read out loud, pasted from a chat and typed by
  // hand, and Base32 is the alphabet that survives all three. It is also why the
  // code can be compared without caring about case.
  var B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

  function toBase32(text) {
    var bytes = new TextEncoder().encode(text);
    var bits = 0, value = 0, out = "";
    for (var i = 0; i < bytes.length; i++) {
      value = (value << 8) | bytes[i];
      bits += 8;
      while (bits >= 5) {
        out += B32[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) out += B32[(value << (5 - bits)) & 31];
    return out;
  }

  function fromBase32(code) {
    var bits = 0, value = 0;
    var bytes = [];
    for (var i = 0; i < code.length; i++) {
      var idx = B32.indexOf(code.charAt(i));
      if (idx < 0) throw new Error("bad base32 character");
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }
    return new TextDecoder().decode(new Uint8Array(bytes));
  }

  function packCode(profile) {
    var body = toBase32(JSON.stringify(packPayload(profile)));
    var groups = [];
    for (var i = 0; i < body.length; i += 4) groups.push(body.slice(i, i + 4));
    return "APEX-" + groups.join("-");
  }

  // @return {ok:true, profile} or {ok:false, why}
  function decodePackCode(raw) {
    var text = String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
    if (text.indexOf("APEX-") !== 0) {
      return { ok: false, why: T("k.pf_import_bad", "That is not a pack code - it starts with APEX-.") };
    }
    var body = text.slice(5).split("-").join("");
    var json;
    try {
      json = JSON.parse(fromBase32(body));
    } catch (e) {
      return { ok: false, why: T("k.pf_import_damaged", "That code is damaged - part of it is missing or wrong.") };
    }
    if (!Array.isArray(json) || json[0] !== PACK_SCHEMA) {
      return { ok: false, why: fill(T("k.pf_import_schema", "That code was made by a different version of this launcher (schema {v})."), { v: Array.isArray(json) ? json[0] : "?" }) };
    }
    if (!json[1] || !json[2]) {
      return { ok: false, why: T("k.pf_import_incomplete", "That code does not say which version or loader it is for.") };
    }
    var mods = (json[8] || []).map(function (row) {
      var at = String(row).lastIndexOf("@");
      return at < 0 ? { projectId: String(row), versionId: "", source: "" }
                    : { projectId: String(row).slice(0, at), versionId: String(row).slice(at + 1), source: "" };
    }).filter(function (m) { return m.projectId; });
    return {
      ok: true,
      profile: {
        versionId: String(json[1]),
        loader: String(json[2]),
        memoryMb: Number(json[3]) || 4096,
        toggles: { g1gc: !!json[4], precompile: !!json[5], autoFreeRam: !!json[6], multiThreadedChunks: !!json[7] },
        mods: mods
      }
    };
  }

  window.__apexPack = { code: function (p) { return packCode(p); }, decode: function (c) { return decodePackCode(c); } };

  function renderProfiles() {
    var list = document.getElementById("profile-list");
    if (!list) return;
    list.innerHTML = "";
    profiles.forEach(function (p) {
      var li = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pf-row" + (p.id === activeProfileId ? " is-active" : "");
      btn.setAttribute("data-profile", p.id);
      var img = document.createElement("img");
      img.className = "pf-thumb"; img.src = p.art; img.alt = "";
      var main = document.createElement("div");
      main.className = "pf-row-main";
      var name = document.createElement("div");
      name.className = "pf-row-name";
      name.textContent = p.nameKey ? T(p.nameKey, p.name) : p.name;
      if (p.id === activeProfileId) name.appendChild(document.createTextNode(" "));
      if (p.id === activeProfileId) { var a = document.createElement("small"); a.textContent = T("k.pf_active", "(Active)"); name.appendChild(a); }
      var sub = document.createElement("div");
      sub.className = "pf-row-sub"; sub.textContent = p.summaryKey ? T(p.summaryKey, p.summary) : p.summary;
      main.appendChild(name); main.appendChild(sub);
      btn.appendChild(img); btn.appendChild(main);
      btn.addEventListener("click", function () {
        activeProfileId = p.id; saveProfiles(); renderProfiles(); syncProfileControls();
      });
      li.appendChild(btn); list.appendChild(li);
    });

    renderBackups();

    var sel = document.getElementById("profile-select");
    if (sel) {
      sel.innerHTML = "";
      profiles.forEach(function (p) {
        var o = document.createElement("option");
        o.value = p.id;
        o.textContent = (p.nameKey ? T(p.nameKey, p.name) : p.name) + " (" + p.versionId + " " + (p.loader === "vanilla" ? "Vanilla" : p.loader.charAt(0).toUpperCase() + p.loader.slice(1)) + ")";
        if (p.id === activeProfileId) o.selected = true;
        sel.appendChild(o);
      });
    }
  }


  // Backups for the active profile: what was taken, why, and a button that puts the
  // profile back. The row only says "restored" when the main process verified every
  // file it wrote against the snapshot's hash.
  var backupsBusy = false;
  var backupProfile = null;   // the game profile on disk, which is what a backup copies
  function backupProfileId() {
    return backupProfile && backupProfile.id ? backupProfile.id : null;
  }
  function renderBackups() {
    var list = document.getElementById("backup-list");
    if (!list) return;
    list.innerHTML = "";
    if (!window.apexDesktop || !window.apexDesktop.backup) return;
    window.apexDesktop.backup.profiles().then(function (who) {
      var profiles = (who && who.profiles) || [];
      backupProfile = profiles.find(function (x) { return x.id === who.activeProfile; }) || profiles[0] || null;
      if (!backupProfile) {
        var none = document.createElement("li");
        none.className = "pf-row pf-row-empty";
        none.textContent = T("v.profiles.no_game_profile", "No game profile yet, so there is nothing to back up.");
        list.appendChild(none);
        return;
      }
      // say which profile these are backups of: the presets at the top of this screen
      // are not the game profile a backup copies, and a label that let them be
      // confused would be worse than no label
      var label = document.getElementById("backup-profile");
      if (label) {
        label.textContent = fill(T("v.profiles.backups_for", "For the game profile {name} ({version} {loader})."), {
          name: backupProfile.name || backupProfile.id,
          version: backupProfile.version || "",
          loader: backupProfile.loader || ""
        });
      }
      return window.apexDesktop.backup.list({ profileId: backupProfile.id });
    }).then(function (res) {
      if (!res) return;
      if (!res || !res.ok) return;
      if (!res.backups.length) {
        var empty = document.createElement("li");
        empty.className = "pf-row pf-row-empty";
        empty.textContent = T("v.profiles.no_backups", "No backups yet. One is taken automatically before a mod install.");
        list.appendChild(empty);
        return;
      }
      res.backups.forEach(function (b) {
        var li = document.createElement("li");
        var row = document.createElement("div");
        row.className = "pf-row";
        var main = document.createElement("div");
        main.className = "pf-row-main";
        var name = document.createElement("div");
        name.className = "pf-row-name";
        name.textContent = when(b.at);
        var sub = document.createElement("div");
        sub.className = "pf-row-sub";
        sub.textContent = reasonText(b.reason) + " - " + fill(T(b.files === 1 ? "v.profiles.files_one" : "v.profiles.files_many", b.files === 1 ? "{n} file" : "{n} files"), { n: b.files });
        main.appendChild(name); main.appendChild(sub);
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn";
        btn.textContent = T("v.profiles.restore", "Restore");
        btn.addEventListener("click", function () {
          if (backupsBusy) return;
          backupsBusy = true;
          var status = document.getElementById("backup-status");
          if (status) { status.hidden = false; status.textContent = T("v.profiles.restoring", "Putting the profile back..."); }
          window.apexDesktop.backup.restore({ profileId: backupProfileId(), id: b.id }).then(function (out) {
            backupsBusy = false;
            if (status) {
              status.hidden = false;
              status.textContent = out && out.ok
                ? fill(T("v.profiles.restored", "Restored: {n} files, {m} removed, every file checked against the backup."), { n: out.files, m: out.removed.length })
                : T("v.profiles.restore_failed", "The rollback did not complete, so nothing was reported as restored.");
            }
            renderBackups();
          });
        });
        row.appendChild(main); row.appendChild(btn);
        li.appendChild(row); list.appendChild(li);
      });
    }).catch(function () {});
  }

  // the time and the reason both follow the selected language: an Arabic screen with
  // "manual - 15 files" in the middle of it is the same fault as a mislabelled button
  function when(iso) {
    try {
      var d = new Date(iso);
      var ar = document.documentElement.lang === "ar";
      return d.toLocaleString(ar ? "ar-EG" : "en-GB");
    } catch (e) { return iso; }
  }

  function reasonText(reason) {
    var r = String(reason || "");
    if (r === "manual") return T("v.profiles.reason_manual", "Taken by hand");
    var m = /^before installing (.+)$/.exec(r);
    if (m) return fill(T("v.profiles.reason_install", "Before installing {mod}"), { mod: m[1] });
    if (/^before rollback/.test(r)) return T("v.profiles.reason_rollback", "Before a rollback");
    return r;
  }


  // The mod check: what the jars say about each other. Every finding is a sentence in
  // the selected language, built from the jar's own facts, and it names the files so he
  // can act on it without opening anything.
  function findingText(f) {
    switch (f.code) {
      case 'duplicate':
        return fill(T("v.profiles.f_duplicate", "The same mod is in the folder twice: {id} ({files}). Keep one."), { id: f.id, files: (f.files || []).join(", ") });
      case 'wrong_minecraft':
        return fill(T("v.profiles.f_wrong_mc", "{name} is built for Minecraft {wants}, and this profile is {minecraft}."), { name: f.name || f.file, wants: f.wants, minecraft: f.minecraft });
      case 'needs_fabric_api':
        return fill(T("v.profiles.f_fabric_api", "{mods} need Fabric API, and it is not in this profile."), { mods: (f.mods || []).join(", ") });
      case 'missing_dependency':
        return fill(T("v.profiles.f_missing_dep", "{name} needs {needs}, and it is not in this profile."), { name: f.name || f.file, needs: f.needs });
      case 'dependency_version':
        return fill(T("v.profiles.f_dep_version", "{name} needs {needs} {wants}, and this profile has {has}."), { name: f.name || f.file, needs: f.needs, wants: f.wants, has: f.has });
      case 'declared_conflict':
        return fill(T("v.profiles.f_conflict", "{name} says it conflicts with {other} ({otherFile})."), { name: f.name || f.file, other: f.other, otherFile: f.otherFile });
      default:
        return f.code;
    }
  }

  function renderCheck(res) {
    var list = document.getElementById("conflict-list");
    var status = document.getElementById("conflict-status");
    if (!list) return;
    list.innerHTML = "";
    if (!res || !res.ok) {
      if (status) { status.hidden = false; status.textContent = T("v.profiles.check_failed", "The check could not read the profile."); }
      return;
    }
    if (!res.findings.length) {
      var ok = document.createElement("li");
      ok.className = "pf-row pf-row-empty";
      ok.textContent = fill(T("v.profiles.check_clean", "No clashes: {n} mods checked."), { n: res.mods.length });
      list.appendChild(ok);
      if (status) status.hidden = true;
      return;
    }
    res.findings.forEach(function (f) {
      var li = document.createElement("li");
      var row = document.createElement("div");
      row.className = "pf-row";
      var main = document.createElement("div");
      main.className = "pf-row-main";
      var name = document.createElement("div");
      name.className = "pf-row-name";
      name.textContent = findingText(f);
      main.appendChild(name);
      row.appendChild(main);
      li.appendChild(row);
      list.appendChild(li);
    });
    if (status) {
      status.hidden = false;
      var one = res.findings.length === 1;
      status.textContent = fill(T(one ? "v.profiles.check_count_one" : "v.profiles.check_count", one ? "1 thing to fix." : "{n} things to fix."), { n: res.findings.length });
    }
  }

  (function wireCheck() {
    var btn = document.getElementById("conflict-check");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var status = document.getElementById("conflict-status");
      if (status) { status.hidden = false; status.textContent = T("v.profiles.checking", "Reading the jars..."); }
      window.apexDesktop.conflicts({ profileId: backupProfileId() }).then(renderCheck).catch(function () {
        if (status) { status.hidden = false; status.textContent = T("v.profiles.check_failed", "The check could not read the profile."); }
      });
    });
  })();


  // Themes: three looks over the same layout. The choice is written to the launcher's
  // preferences, so it is still there the next time the window opens.
  var THEMES = ["classic", "glass-gold", "glass-neon"];
  function applyTheme(name) {
    var t = THEMES.indexOf(name) >= 0 ? name : "classic";
    if (t === "classic") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    var cards = document.querySelectorAll("[data-theme-pick]");
    for (var i = 0; i < cards.length; i += 1) {
      cards[i].classList.toggle("is-on", cards[i].getAttribute("data-theme-pick") === t);
    }
    return t;
  }
  function setTheme(name) {
    var t = applyTheme(name);
    try {
      if (window.apexDesktop && window.apexDesktop.prefs) window.apexDesktop.prefs.set({ theme: t });
    } catch (e) { /* the look is applied either way; the save is what may fail */ }
  }
  (function wireThemes() {
    var cards = document.querySelectorAll("[data-theme-pick]");
    for (var i = 0; i < cards.length; i += 1) {
      cards[i].addEventListener("click", function () { setTheme(this.getAttribute("data-theme-pick")); });
    }
    if (window.apexDesktop && window.apexDesktop.prefs) {
      window.apexDesktop.prefs.get().then(function (res) {
        var saved = res && res.prefs && res.prefs.theme;
        applyTheme(saved || "classic");
      }).catch(function () { applyTheme("classic"); });
    }
  })();


  // Background packs sit in their own layer over the picture, and the choice is
  // stored on its own - never inside the theme - so switching theme or restarting
  // does not throw away the picture he picked. Choosing "Default" lifts the layer and
  // his own picture (or the shipped one) is what shows again.
  var PACKS = ["default", "green", "ember", "sea"];
  function applyPack(name, still) {
    var pack = PACKS.indexOf(name) >= 0 ? name : "default";
    var hero = document.getElementById("hero");
    if (hero) {
      if (pack === "default") hero.removeAttribute("data-pack");
      else hero.setAttribute("data-pack", pack);
      hero.classList.toggle("is-still", !!still);
    }
    var cards = document.querySelectorAll("[data-pack-pick]");
    for (var i = 0; i < cards.length; i += 1) {
      cards[i].classList.toggle("is-on", cards[i].getAttribute("data-pack-pick") === pack);
    }
    var btn = document.getElementById("pack-still");
    if (btn) btn.setAttribute("aria-pressed", still ? "true" : "false");
    return pack;
  }
  function savePack(pack, still) {
    try {
      if (window.apexDesktop && window.apexDesktop.prefs) window.apexDesktop.prefs.set({ bgPack: pack, bgStill: !!still });
    } catch (e) { /* applied either way */ }
  }
  (function wirePacks() {
    var still = false;
    var cards = document.querySelectorAll("[data-pack-pick]");
    for (var i = 0; i < cards.length; i += 1) {
      cards[i].addEventListener("click", function () {
        var pack = applyPack(this.getAttribute("data-pack-pick"), still);
        savePack(pack, still);
      });
    }
    var btn = document.getElementById("pack-still");
    if (btn) btn.addEventListener("click", function () {
      still = !still;
      var hero = document.getElementById("hero");
      var current = (hero && hero.getAttribute("data-pack")) || "default";
      applyPack(current, still);
      savePack(current, still);
    });
    if (window.apexDesktop && window.apexDesktop.prefs) {
      window.apexDesktop.prefs.get().then(function (res) {
        var p = (res && res.prefs) || {};
        still = !!p.bgStill;
        applyPack(p.bgPack || "default", still);
      }).catch(function () { applyPack("default", false); });
    }
  })();


  // Arabic counts its own way: one, a dual, then the plural for three to ten, then back
  // to the singular. A numeral stuck on the front of a plural is not how anyone writes
  // it, so the word carries the count wherever there is a word for it.
  function ramVerdict(mb) {
    var g = mb / 1024;
    var total = window.__apexTotalMb || 0;
    if (total && mb > total) {
      // a statement of fact, not a red alarm: a new player must not be told the app
      // is broken before they have pressed anything
      return { text: fill(T("k.pf_ram_over_machine", "This machine has {total}. This profile asks for more."), { total: gb(total) }), bad: false, fixable: true };
    }
    if (g < 2) return { text: T("k.pf_ram_low", "Too little - the game will stutter and may not start."), bad: true };
    if (g > 8) return { text: T("k.pf_ram_high", "More than this rarely helps and can slow the rest of the machine."), bad: true };
    return { text: fill(T("k.pf_ram_ok", "Optimal allocation - {gb} allocated."), { gb: gb(mb) }), bad: false };
  }

  (function wireBackupNow() {
    var btn = document.getElementById("backup-now");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var status = document.getElementById("backup-status");
      if (!backupProfileId()) {
        if (status) { status.hidden = false; status.textContent = T("v.profiles.no_game_profile", "No game profile yet, so there is nothing to back up."); }
        return;
      }
      if (status) { status.hidden = false; status.textContent = T("v.profiles.backing_up", "Taking a backup..."); }
      window.apexDesktop.backup.now({ profileId: backupProfileId(), reason: "manual" }).then(function (out) {
        if (status) {
          status.hidden = false;
          status.textContent = out && out.ok
            ? fill(T("v.profiles.backup_taken", "Backup taken: {n} files."), { n: out.backup.files.length })
            : T("v.profiles.backup_failed", "The backup did not complete.");
        }
        renderBackups();
      });
    });
  })();

  function syncProfileControls() {
    var p = activeProfile();
    var slider = document.getElementById("ram-slider");
    if (slider) slider.value = String(p.memoryMb);
    var value = document.getElementById("ram-value");
    if (value) value.textContent = gb(p.memoryMb);
    var verdict = document.getElementById("ram-verdict");
    if (verdict) {
      var v = ramVerdict(p.memoryMb);
      verdict.textContent = v.text;
      // one button, and it only acts when it is pressed
      var fitBtn = document.getElementById("ram-fit");
      if (v.fixable) {
        if (!fitBtn) {
          fitBtn = document.createElement("button");
          fitBtn.id = "ram-fit";
          fitBtn.type = "button";
          fitBtn.className = "btn btn-quiet";
          fitBtn.style.marginInlineStart = "8px";
          fitBtn.addEventListener("click", function () {
            var total = Number(window.__apexTotalMb) || 0;
            if (!total) return;
            var fit = Math.max(1024, Math.floor((total * 0.6) / 512) * 512);
            var prof = activeProfile();
            prof.memoryMb = fit;
            saveProfiles();
            syncProfileControls();
          });
          verdict.parentNode.appendChild(fitBtn);
        }
        fitBtn.textContent = T("k.pf_ram_fit", "Set it to what this machine can give");
        fitBtn.hidden = false;
      } else if (fitBtn) {
        fitBtn.hidden = true;
      }
      verdict.style.color = v.bad ? "#f0a8a3" : "";
      verdict.style.background = v.bad ? "rgba(224,85,77,0.10)" : "";
      verdict.style.borderColor = v.bad ? "rgba(224,85,77,0.30)" : "";
    }
    // the machine's own total, from the main process, or nothing at all: a figure
    // derived from the slider would be a number about his machine that nothing
    // measured
    var total = document.getElementById("ram-total");
    var realTotal = window.__apexTotalMb || 0;
    if (total) {
      total.innerHTML = realTotal
        ? gb(realTotal) + "<small>" + T("v.profiles.total_ram", "TOTAL SYSTEM RAM") + "</small>"
        : "";
    }
    var sliderEl = document.getElementById("ram-slider");
    if (sliderEl) {
      // the ceiling covers the machine and the profile: a profile saved at 8 GB on
      // a bigger machine must not be silently clamped to 2 GB on a smaller one, and
      // the verdict below is what tells him it is too much here
      sliderEl.max = String(Math.max(realTotal || 0, p.memoryMb, 8192));
    }
    var boxes = document.querySelectorAll("#optimizer-toggles input[data-opt]");
    for (var i = 0; i < boxes.length; i++) {
      var key = boxes[i].getAttribute("data-opt");
      boxes[i].checked = !!p.toggles[key];
    }
    var code = document.getElementById("pack-code");
    if (code) code.value = packCode(p);

    // he should know what he is handing someone before he hands it over
    var what = document.getElementById("pack-what");
    if (what) {
      var on = [];
      if (p.toggles.g1gc) on.push(T("k.pf_t_g1gc", "G1GC"));
      if (p.toggles.precompile) on.push(T("k.pf_t_precompile", "pre-compile"));
      if (p.toggles.autoFreeRam) on.push(T("k.pf_t_ram", "auto-free RAM"));
      if (p.toggles.multiThreadedChunks) on.push(T("k.pf_t_chunks", "multi-threaded chunks"));
      var modCount = (p.mods || []).length;
      what.innerHTML = fill(T("k.pf_what", "<b>{mcv}</b> · {ld} · <b>{ram}</b> · {opts} · <b>{n}</b> mod(s)"), {
        mcv: p.versionId,
        ld: p.loader.charAt(0).toUpperCase() + p.loader.slice(1),
        ram: gb(p.memoryMb),
        opts: on.length ? on.join(", ") : T("k.pf_what_none", "no optimizer toggles"),
        n: modCount
      });
    }
  }

  document.addEventListener("apex:route", function (ev) {
    if (!ev || !ev.detail || ev.detail.route !== "profiles") return;
    renderProfiles();
    syncProfileControls();
  });

  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (!t) return;
    if (t.id === "ram-slider") {
      var p = activeProfile();
      p.memoryMb = parseInt(t.value, 10) || 4096;
      saveProfiles(); syncProfileControls();
      return;
    }
    if (t.matches && t.matches("#optimizer-toggles input[data-opt]")) {
      var q = activeProfile();
      q.toggles[t.getAttribute("data-opt")] = !!t.checked;
      saveProfiles(); syncProfileControls();
    }
  });

  document.addEventListener("focusin", function (ev) {
    var t = ev.target;
    if (t && t.id === "pack-code" && t.select) t.select();
  });

  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t && t.id === "profile-select") {
      activeProfileId = t.value; saveProfiles(); renderProfiles(); syncProfileControls();
    }
  });


  // the three buttons on the share card, and the one that saves and launches
  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest("[data-action]") : null;
    if (!el) return;
    var action = el.getAttribute("data-action");
    var status = document.getElementById("pack-status");
    function say(text, bad) {
      if (!status) return;
      status.hidden = false;
      status.textContent = text;
      status.style.color = bad ? "#f0a8a3" : "#7f8695";
    }
    if (action === "pack-copy") {
      var field = document.getElementById("pack-code");
      var code = field ? field.value : "";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(function () {
          say(T("k.pf_copied", "Code copied."), false);
        }).catch(function () {
          say(T("k.pf_copy_failed", "Could not copy - select the code and copy it."), true);
        });
      } else {
        say(T("k.pf_copy_failed", "Could not copy - select the code and copy it."), true);
      }
      return;
    }
    if (action === "pack-share") {
      var p = activeProfile();
      var shareCode = packCode(p);
      if (navigator.share) {
        navigator.share({ title: p.name, text: shareCode }).catch(function () {});
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareCode).then(function () {
          say(T("k.pf_share_copied", "Sharing is not available here, so the code was copied instead."), false);
        }).catch(function () {});
      } else {
        say(T("k.pf_share_unavailable", "Sharing is not available on this machine."), true);
      }
      return;
    }
    if (action === "pack-import") {
      var input = document.getElementById("pack-import");
      var decoded = decodePackCode(input ? input.value : "");
      if (!decoded.ok) {
        say(decoded.why, true);
        return;
      }
      var made = decoded.profile;
      made.id = "imported-" + Date.now();
      made.name = T("k.pf_import_name", "Imported profile");
      made.nameKey = null;
      made.summary = fill(T("k.pf_import_summary", "{n} mod(s), {mcv} {ld}"), {
        n: made.mods.length, mcv: made.versionId, ld: made.loader
      });
      made.summaryKey = null;
      made.art = "assets/card-art.jpg";
      profiles.push(made);
      activeProfileId = made.id;
      saveProfiles(); renderProfiles(); syncProfileControls();
      // an import never installs anything by itself: it says what the profile holds
      // and leaves the pressing to him
      say(fill(T("k.pf_import_ok", "Imported. {n} mod(s) for {mcv} {ld} - nothing has been installed yet."), {
        n: made.mods.length, mcv: made.versionId, ld: made.loader
      }), false);
      return;
    }
    if (action === "save-launch") {
      saveProfiles();
      var play = document.getElementById("play-button") || document.querySelector("[data-action='play']");
      if (play) play.click();
      return;
    }
  });


  // ---------------------------------------------------------------- crash report
  // Opened automatically when the launcher reports a confirmed crash. Nothing here
  // guesses: the title, the evidence and the button all come from the analysis, and
  // when the analysis is not certain the button is not shown at all.
  var crashState = { analysis: null, fix: null, crashFile: null };

  function showCrash(result) {
    if (!result || !result.ok) return;
    crashState.analysis = result.analysis;
    crashState.crashFile = result.crashFile;
    var title = document.getElementById("crash-title");
    var detail = document.getElementById("crash-detail");
    var evidence = document.getElementById("crash-evidence");
    var files = document.getElementById("crash-files");
    var fix = document.getElementById("crash-fix");
    var out = document.getElementById("crash-result");
    var a = result.analysis;
    if (title) title.textContent = a.titleKey ? T(a.titleKey, a.title) : a.title;
    if (detail) detail.textContent = result.analysis.detail || "";
    if (evidence) evidence.textContent = (result.analysis.evidence || []).join("\n") || T("k.crash_no_lines", "The log held no lines that name a cause.");
    if (files) {
      files.textContent = result.crashFile
        ? fill(T("k.crash_files", "Report: {f}"), { f: result.crashFile })
        : T("k.crash_no_file", "No crash report was written; the lines above are from the game log.");
    }
    if (out) { out.hidden = true; out.textContent = ""; out.classList.remove("is-bad"); }
    if (fix) {
      if (result.analysis.action) {
        fix.hidden = false;
        var act = result.analysis.action;
        fix.textContent = act.labelKey ? fill(T(act.labelKey, act.label), act.labelVars || {}) : act.label;
        fix.setAttribute("title", result.analysis.action.does || "");
        crashState.fix = result.analysis.action;
      } else {
        fix.hidden = true;
        crashState.fix = null;
      }
    }
    if (window.ApexSetRoute) window.ApexSetRoute("crash");
  }
  window.ApexCrash = { show: showCrash };

  document.addEventListener("click", function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest("#crash-fix, #crash-close") : null;
    if (!el) return;
    if (el.id === "crash-close") { if (window.ApexSetRoute) window.ApexSetRoute("home"); return; }
    var action = crashState.fix;
    if (!action) return;
    var out = document.getElementById("crash-result");
    function say(text, bad) {
      if (!out) return;
      out.hidden = false;
      out.textContent = text;
      out.classList.toggle("is-bad", !!bad);
    }
    if (action.id === "raise-memory") {
      var p = activeProfile();
      var was = p.memoryMb;
      p.memoryMb = Math.min(was + 2048, (window.__apexTotalMb || was + 2048));
      saveProfiles(); syncProfileControls();
      say(fill(T("k.crash_memory_done", "Memory raised from {was} to {now}. Start the game again to use it."), { was: gb(was), now: gb(p.memoryMb) }), false);
      return;
    }
    if (!window.apexDesktop || !window.apexDesktop.crashFix) { say(T("k.crash_fix_unavailable", "This build cannot apply that fix."), true); return; }
    window.apexDesktop.crashFix({ action: action, analysis: crashState.analysis, profileId: activeProfile().id })
      .then(function (res) {
        if (res && res.ok) {
          say(res.did || T("k.crash_fix_done", "Done."), false);
          if (res.undo) crashState.fix = res.undo;
        } else {
          say((res && res.why) || T("k.crash_fix_failed", "The fix did not work."), true);
        }
      })
      .catch(function (err) { say(window.ApexErrorText ? window.ApexErrorText(err, T("k.crash_fix_failed", "The fix did not work.")) : String(err), true); });
  });

  var pendingInstall = null;

  // the veil is driven by the launcher's own steps, so what the player reads is
  // what is actually happening rather than a timed animation
  // a confirmed crash opens the report without being asked for
  window.apexDesktop.onProgress(function (p) {
    if (!p || p.phase !== "error") return;
    var gameDir = (window.__apexInfo && window.__apexInfo.gameDir) || null;
    if (!gameDir || !window.apexDesktop.crashAnalyze) return;
    window.apexDesktop.crashAnalyze({ gameDir: gameDir, crashFile: p.crashFile || null }).then(showCrash).catch(function () {});
  });

  window.apexDesktop.onProgress(function (p) {
    if (!p || p.phase !== "relaunch") return;
    if (p.step === "preparing") {
      // a relaunch is not a download: the jar is already on disk and the game is
      // being reopened, so the headline says that instead
      if (p.phase === "relaunch") veil.show("k.veil_ready", "Getting the mod ready", "k.veil_closing", "Closing the game");
      else veil.show("k.veil_title", "Downloading mod");
    }
    else if (p.step === "starting") veil.at(38, "k.veil_starting", "Starting the game", false);
    else if (p.step === "loading") veil.at(74, "k.veil_loading", "Loading your world", true);
    else if (p.step === "ready") veil.done();
    else if (p.step === "failed") veil.fail(p.why);
  });

  window.apexDesktop.onProgress(function (p) {
    if (p.phase !== "mod") return;
    var pct = Math.max(0, Math.min(100, p.percent || 0));
    if (pendingInstall && pendingInstall.btn) {
      // not "fill": that name is the translation helper, and var hoists, so the
      // whole callback was shadowed and every progress event threw a TypeError
      var fillEl = pendingInstall.btn.querySelector(".cta-fill");
      var label = pendingInstall.btn.querySelector(".cta-label");
      if (fillEl) fillEl.style.width = pct + "%";
      if (label) label.textContent = fill(T("k.downloading_upper", "DOWNLOADING {pct}%"), { pct: Math.round(pct) });
    }
    // through setStatus, not straight into the node: setStatus is what unhides the
    // pill, and writing textContent here left the text in a display:none box - the
    // status line had the words and the player had nothing
    if (pendingInstall && document.body.getAttribute("data-route") !== "downloads") {
      window.ApexUI.setStatus(fill(T("k.st_mod_downloading", "Downloading {file} • {pct}%{speed}"), {
        file: p.label || T("k.st_mod_file", "mod"),
        pct: Math.round(pct),
        speed: p.speed ? fill(T("k.st_speed", " • {speed} MB/s"), { speed: (p.speed / 1048576).toFixed(1) }) : ""
      }), "downloading");
    }
  });

  // A mod is installed INTO a profile: that folder is what the game reads. With
  // no profile the press used to go nowhere. It now asks for one first, in the
  // dialog the app already uses for profiles, says why, and carries the same
  // install on into the new profile - the press is not wasted, and cancelling
  // leaves the mod exactly where it was.
  function beginModInstall(btn, id, pid) {
      btn.className = "dc-cta is-busy";
      // seeded in the interface language: the first progress event replaces it,
      // but until then the user saw an English literal on an Arabic screen
      btn.innerHTML = '<span class="cta-fill"></span><span class="cta-label">' +
        fill(T("k.downloading_upper", "DOWNLOADING {pct}%"), { pct: 0 }) + '</span>';
      pendingInstall = { btn: btn, id: id };
      window.apexDesktop.mods.install({ projectId: id, loader: currentLoader(), gameVersion: currentVersion(), profileId: pid, projectType: state.projectType })
        .then(function (res) {
          if (pendingInstall && pendingInstall.btn === btn) pendingInstall = null;
          if (res.ok) {
            btn.className = "dc-cta is-installed";
            btn.textContent = "✓ " + T("k.installed", "INSTALLED");
            if (res.id) state.installed.add(res.id);
            refreshInstalled().then(function (list) {
              updateCounts(list);
              if (document.body.getAttribute("data-route") === "installed-mods") renderInstalled();
            });
          } else {
            btn.className = "dc-cta is-update";
            btn.textContent = T("k.failed_upper", "FAILED");
            var why = (res && res.error) ? window.ApexErrorText(res.error, "unknown reason") : ((res && res.message) || "unknown reason");
            // "no file for your version" is not a mystery: name the versions that
            // do exist, on the card, where it stays until the next press
            if (res && res.code === "no-version") {
              var card = btn.parentNode;
              var line = card && card.querySelector ? card.querySelector(".dc-note") : null;
              if (!line && card && card.appendChild) { line = document.createElement("p"); line.className = "dc-note"; card.appendChild(line); }
              if (line) {
                line.textContent = (res.available && res.available.length)
                  ? fill(T("k.mod_versions", "This mod is available for: {list}"), { list: res.available.join(", ") })
                  : T("k.mod_no_version", "No file of this mod matches this Minecraft version and loader.");
                line.hidden = false;
              }
            }
            if (window.ApexEngine) window.ApexEngine.toast(fill(T("k.t_install_failed", "Install failed: {why}"), { why: why }));
            if (window.apexDesktop.log && window.apexDesktop.log.note) window.apexDesktop.log.note("mod install failed: " + id + " :: " + why);
          }
        }).catch(function (err) {
          if (pendingInstall && pendingInstall.btn === btn) pendingInstall = null;
          btn.className = "dc-cta is-get";
          btn.textContent = "↓ " + T("k.install", "INSTALL");
          if (window.ApexEngine && window.ApexEngine.toast) {
            window.ApexEngine.toast(window.ApexErrorText(err, T("k.install_failed", "The install did not finish. Try again.")));
          }
        });
  }

  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-install]");
    if (btn) {
      e.preventDefault();
      if (btn.classList.contains("is-installed") || btn.classList.contains("is-busy")) return;
      var id = btn.getAttribute("data-install");
      var pid = profileId();
      var profNow = window.ApexProfile && window.ApexProfile.active ? window.ApexProfile.active() : null;
      if (pid && profNow && !profNow.loader && window.ApexProfile.askForLoader) {
        // a vanilla profile cannot load a mod: say what converting does, then do it
        window.ApexProfile.askForLoader(currentVersion()).then(function (converted) {
          if (!converted) return;
          beginModInstall(btn, id, pid);
        });
        return;
      }
      if (!pid && window.ApexProfile && window.ApexProfile.needForInstall) {
        window.ApexProfile.needForInstall(currentVersion()).then(function (prof) {
          if (!prof) return;               // cancelled: the mod stays on screen
          beginModInstall(btn, id, prof.id);
        });
        return;
      }
      beginModInstall(btn, id, pid);
      return;
    }
    var sw = e.target.closest && e.target.closest(".mc .sw");
    if (sw) {
      e.preventDefault();
      var card = sw.closest(".mc");
      var wantOn = card.getAttribute("data-state") !== "on";
      window.apexDesktop.mods.toggleMod({ gameVersion: currentVersion(), profileId: profileId(), key: card.getAttribute("data-key"), enabled: wantOn })
        .then(function (res) {
          if (res.ok) {
            // the card shows what the folder says now: the launcher renames the jar
            // and reads the result back, so a hand-dropped mod and one the launcher
            // installed behave the same way
            card.setAttribute("data-state", res.enabled ? "on" : "off");
            sw.classList.toggle("is-on", !!res.enabled);
            card.querySelector(".mc-state").textContent = res.enabled ? T("k.enabled", "ENABLED") : T("k.disabled", "DISABLED");
            card.setAttribute("data-file", (res.files && res.files[0]) || "");
            card.setAttribute("data-dir", res.dir || "");
          } else if (window.ApexEngine && window.ApexEngine.toast) {
            window.ApexEngine.toast(res && res.error ? window.ApexErrorText(res.error, T("k.toggle_failed", "That mod could not be switched.")) : T("k.toggle_failed", "That mod could not be switched."));
          }
        }).catch(function (err) {
          // a toggle on a stale card used to move nothing and say nothing
          if (window.ApexEngine && window.ApexEngine.toast) {
            window.ApexEngine.toast(window.ApexErrorText(err, T("k.toggle_failed", "That mod could not be switched.")));
          }
        });
      return;
    }
    var fix = e.target.closest && e.target.closest(".mc-fixolder");
    if (fix) {
      e.preventDefault();
      var key = fix.getAttribute("data-key");
      fix.disabled = true;
      window.apexDesktop.mods.disableOlder({ gameVersion: currentVersion(), profileId: profileId(), key: key })
        .then(function (res) {
          if (res && res.ok) {
            if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(T("k.older_disabled", "The older copy is off. The newest one is still on."));
            // redraw the row from the folder: the button used to leave the old
            // warning on screen, so the player pressed it again thinking it did nothing
            refreshInstalled().then(function (list) { updateCounts(list); renderInstalled(); });
          } else {
            fix.disabled = false;
            if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(window.ApexErrorText(res && res.error, T("k.toggle_failed", "That mod could not be switched.")));
          }
        }).catch(function (err) {
          fix.disabled = false;
          if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(window.ApexErrorText(err, T("k.toggle_failed", "That mod could not be switched.")));
        });
      return;
    }
    var pill = e.target.closest && e.target.closest("#dm-pills .v3-pill");
    if (pill && !pill.classList.contains("v3-select")) {
      e.preventDefault();
      pills.querySelectorAll(".v3-pill").forEach(function (p) { p.classList.remove("is-active"); });
      pill.classList.add("is-active");
      state.category = pill.getAttribute("data-category") || "all";
      state.cache = {};
      loadMods(true);
    }
  }, true);

  if (search) {
    var timer = null;
    search.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.query = search.value.trim(); state.cache = {}; loadMods(true); }, 350);
    });
  }

  var sortBtn = document.querySelector(".v3-select-sort");
  if (sortBtn) {
    sortBtn.addEventListener("click", function () {
      var order = ["downloads", "relevance", "updated"];
      var label = { downloads: "Most Downloaded", relevance: "Relevance", updated: "Recently Updated" };
      var next = order[(order.indexOf(state.sort) + 1) % order.length];
      state.sort = next;
      sortBtn.innerHTML = 'Sort: <b>' + label[next] + '</b>';
      loadMods();
    });
  }

  if (versionSelect) {
    versionSelect.addEventListener("change", function () {
      if (window.ApexSetVersion) window.ApexSetVersion(versionSelect.value);
      if (document.body.getAttribute("data-route") === "installed-mods") renderInstalled();
      else loadMods();
    });
  }

  document.addEventListener("apex:route", function (e) {
    var route = e.detail && e.detail.route;
    if (route === "download-mods") loadMods(true);
    if (route === "installed-mods") renderInstalled();
  });

  setTimeout(function () {
    var route = document.body.getAttribute("data-route");
    if (route === "download-mods") loadMods(true);
    if (route === "installed-mods") renderInstalled();
  }, 600);

  // A live language switch must repaint the cards too: their buttons and the
  // "Downloads" word are written at render time, not through the i18n table.
  document.addEventListener("apex:language", function () {
    var route = document.body.getAttribute("data-route");
    if (route === "download-mods") loadMods();
    if (route === "installed-mods") renderInstalled();
  });
})();

/* ======================================================== microsoft account
   The device-code flow lives in the main process; this only draws it. */
(function () {
  var auth = window.apexDesktop && window.apexDesktop.auth;
  if (!auth) return;
  var panel = document.getElementById("ms-panel");
  var codeEl = document.getElementById("ms-code");
  var statusEl = document.getElementById("ms-status");
  var openBtn = document.getElementById("ms-open");
  var verifyUrl = "";

  if (openBtn) openBtn.addEventListener("click", function () { if (verifyUrl) auth.open(verifyUrl); });

  auth.onEvent(function (evt) {
    if (!evt) return;
    if (evt.state === "ok" && evt.account) {
      if (window.ApexEngine) {
        window.ApexEngine.setAccount(evt.account);
        window.ApexEngine.closeAccount();
        window.ApexEngine.toast(fill(T("k.t_signed_in", "Signed in as {name}"), { name: evt.account.name }));
      }
      if (panel) panel.hidden = true;
    } else if (evt.state === "error") {
      if (statusEl) statusEl.textContent = evt.message;
    }
  });

  auth.status().then(function (res) {
    if (res && res.ok && res.account && window.ApexEngine) window.ApexEngine.setAccount(res.account);
  }).catch(function () {});
})();

/* ============================================================ wiring pass
   The shell is a copy of the official launcher, so every control it shows has
   to do the thing it says. Anything without a real backend was removed from the
   markup instead of being left there looking alive. */
(function () {
  function toast(msg) {
    if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(msg);
    else if (window.console) console.log("[apex] " + msg);
  }
  function api() { return window.apexDesktop || null; }

  /* A profile whose version has no APEX Menu build: the launcher says so on the
     screen, with the versions that do have one, so a missing mod is never
     mistaken for a broken launcher. */
  if (api() && api().onNotice) {
    api().onNotice(function (n) {
      var box = document.getElementById("mod-note");
      var txt = document.getElementById("mod-note-text");
      if (!box || !txt) return;
      if (n && n.kind === "game-unrecorded") {
        // the pid file could not be written, so a restart will not know the game
        // is running: that is the exact bug this record exists to prevent, and it
        // is said now rather than discovered later
        box.hidden = true;
        toast(T("k.game_unrecorded", "Minecraft is running, but the launcher could not write down that it is. If you restart the launcher now it will not know about this game."));
        return;
      }
      if (!n || n.kind !== "mod-missing") { box.hidden = true; return; }
      var have = (n.available && n.available.length) ? n.available.join(", ") : "";
      var msg = T("k.mod_missing", "APEX Menu has no build for Minecraft {v} ({loader}). The game starts without it.")
        .replace("{v}", n.version).replace("{loader}", n.loader);
      if (have) msg += " " + T("k.mod_missing_have", "Builds exist for {have}.").replace("{have}", have);
      txt.textContent = msg;
      box.hidden = false;
    });
  }
  function route(name) { if (window.ApexUI && window.ApexUI.setRoute) window.ApexUI.setRoute(name); }
  function currentVersion() {
    var sel = document.getElementById("version-select");
    return sel && sel.value ? sel.value : (window.__apexLatest || "");
  }

  // ---------------------------------------------------------- version search
  var vSearch = document.getElementById("versions-search");
  var vList = document.getElementById("version-list");
  if (vSearch && vList) {
    var applySearch = function () {
      var q = vSearch.value.trim().toLowerCase();
      var rows = vList.querySelectorAll(".row");
      var shown = 0;
      Array.prototype.forEach.call(rows, function (row) {
        var hit = !q || String(row.getAttribute("data-version") || "").toLowerCase().indexOf(q) !== -1;
        row.hidden = !hit;
        if (hit) shown += 1;
      });
      var note = document.getElementById("version-note");
      if (note) {
        note.textContent = q
          ? T("k.versions_filtered", "{shown}/{total} versions match \"{q}\"")
              .replace("{shown}", shown).replace("{total}", rows.length).replace("{q}", vSearch.value.trim())
          : T("k.versions_all", "Showing {n} versions straight from Mojang.").replace("{n}", rows.length);
      }
    };
    vSearch.addEventListener("input", applySearch);
    document.addEventListener("apex:versions", function () { setTimeout(applySearch, 30); });
  }

  // ------------------------------------------------------- real version install
  document.addEventListener("click", function (event) {
    var inst = event.target.closest('[data-action="install-version"]');
    if (!inst) return;
    event.preventDefault();
    var row = inst.closest("[data-version]");
    var id = row ? row.getAttribute("data-version") : null;
    if (!id || inst.getAttribute("data-busy") === "1") return;
    var desktop = api();
    if (!desktop || !desktop.install) { toast(T("k.t_needs_desktop_downloads", "Downloads need the desktop app.")); return; }
    var label = inst.textContent;
    inst.setAttribute("data-busy", "1");
    inst.textContent = T("k.installing_dots", "Installing...");
    desktop.install({ versionId: id }).then(function (res) {
      inst.removeAttribute("data-busy");
      // "is on disk now" was said whether or not every file arrived. The launcher
      // now reports what it checked; if it did not verify, this says so instead.
      if (res && res.ok && res.verified !== false) { inst.textContent = T("k.installed", "Installed"); toast(fill(T("k.t_installed_verified", "Minecraft {ver} is installed, and every file was checked against its hash."), { ver: id })); }
      else if (res && res.ok) { inst.textContent = T("k.installed", "Installed"); toast(fill(T("k.t_installed_unverified", "Minecraft {ver} is installed, but some files could not be checked. Press PLAY; the log has the details."), { ver: id })); }
      else {
        inst.textContent = label;
        toast(fill(T("k.t_install_failed", "Install failed: {why}"), { why: (res && res.error ? window.ApexErrorText(res.error, "no reason given") : T("k.t_no_reason", "no reason given")) }));
      }
    }).catch(function (err) {
      inst.removeAttribute("data-busy");
      inst.textContent = label;
      toast(fill(T("k.t_install_failed", "Install failed: {why}"), { why: window.ApexErrorText(err) }));
    });
  });

  // -------------------------------------------------------------- downloads
  document.addEventListener("click", function (event) {
    var pill = event.target.closest("[data-dl-filter]");
    if (pill && window.ApexDl) { window.ApexDl.setFilter(pill.getAttribute("data-dl-filter")); return; }

    var clear = event.target.closest('[data-action="clear-finished"]');
    if (clear) {
      if (!window.ApexDl) return;
      var left = window.ApexDl.clearFinished();
      toast(fill(T("k.t_cleared_downloads", "Cleared the finished downloads from this list ({left} still in progress)."), { left: left }));
      return;
    }

    var cancel = event.target.closest('[data-action="cancel-download"]');
    if (cancel) {
      var desktop = api();
      if (!desktop || !desktop.stop) return;
      desktop.stop().then(function (res) {
        toast(res && res.stopped ? T("k.t_stopped_job", "Stopped the running job.") : T("k.t_nothing_running", "Nothing was running."));
      }).catch(function (err) { toast(fill(T("k.t_could_not_stop", "Could not stop: {why}"), { why: window.ApexErrorText(err) })); });
      return;
    }

    var newVersion = event.target.closest('[data-action="install-new-version"]');
    if (newVersion) { route("versions"); return; }

    var playRow = event.target.closest(".dl-play");
    if (playRow) {
      var main = document.getElementById("play-button");
      if (main) main.click();
      route("home");
      return;
    }
  });

  // The Installed pill has one writer (updateCounts). This used to write the
  // same element with a different word, so the pill depended on which ran last.
  function paintInstalledCount() {}
  window.paintInstalledCount = paintInstalledCount;
  document.addEventListener("apex:mods-changed", function () { setTimeout(paintInstalledCount, 400); });
  document.addEventListener("apex:profile-changed", function () {
    setTimeout(function () {
      document.dispatchEvent(new CustomEvent("apex:mods-changed"));
      paintInstalledCount();
      // Repaint the screen the user is on. This used to click Installed Mods
      // and then Home, which threw the user off whatever screen they were
      // working on - picking a profile in the Download Mods picker dumped them
      // on Home with the search box gone.
      var here = document.body.getAttribute("data-route");
      if (here) document.dispatchEvent(new CustomEvent("apex:route", { detail: { route: here } }));
    }, 200);
  });
  document.addEventListener("apex:route", function () { setTimeout(paintInstalledCount, 400); });
  window.addEventListener("load", function () { setTimeout(paintInstalledCount, 1200); });

  // ------------------------------------------------------- Java on this PC
  function refreshJavaNote() {
    var note = document.getElementById("java-note");
    if (!note) return;
    var desktop = window.apexDesktop;
    if (!desktop || !desktop.java) { note.textContent = T("k.java_needs_desktop", "Java detection needs the desktop app."); return; }
    // The Settings row that says which Java is in use is painted from the same
    // answer as the note under it. It used to be static markup saying "Java 21"
    // on every Minecraft version and in both languages.
    function paintRow(res) {
      var row = document.getElementById("java-path");
      if (!row) return;
      row.textContent = res && res.major
        ? fill(T("k.java_auto_row", "Auto · Java {ver}"), { ver: res.major })
        : T("k.java_auto_row_unknown", "Auto · not found");
    }
    function paint(res, prefix) {
      paintRow(res);
      if (res && res.path) {
        var short = String(res.path).replace(/^.*[\\\/]([^\\\/]+[\\\/][^\\\/]+)$/, "...$1");
        note.removeAttribute("data-warn");
        note.textContent = (prefix || T("k.using", "Using")) + " " + T("k.java_word", "Java") + " " + (res.major || "?") + " - " + short;
      } else {
        note.setAttribute("data-warn", "1");
        note.textContent = T("k.no_java_note", "No Java found on this PC. PLAY will download the Java this version needs (about 45 MB) the first time.");
      }
    }
    desktop.java.detect().then(function (res) { paint(res); }).catch(function () {
      note.textContent = T("k.java_check_failed", "Could not check for Java.");
      // the row must not keep saying "Auto" as if a Java were set when the
      // question could not be answered at all
      var row = document.getElementById("java-path");
      if (row) row.textContent = T("k.java_auto_row_unchecked", "Auto · could not check");
    });
    // Two places show the same Java setting. Both get the same two controls, and
    // both are bound here: before, Settings > Java offered Browse only.
    Array.prototype.forEach.call(document.querySelectorAll("[data-java-browse], #java-browse"), function (browse) {
      if (browse.getAttribute("data-bound") === "1") return;
      browse.setAttribute("data-bound", "1");
      browse.addEventListener("click", function () {
      desktop.java.choose().then(function (res) {
        if (!res || res.canceled) return;
        if (res.ok) { paint(res, T("k.using", "Using")); if (window.ApexEngine) window.ApexEngine.toast(T("k.t_java_saved", "Java path saved.")); }
        else {
          note.setAttribute("data-warn", "1");
          note.textContent = res.error ? window.ApexErrorText(res.error, T("k.java_unusable", "That file is not a usable Java.")) : T("k.java_unusable", "That file is not a usable Java.");
        }
      }).catch(function (err) { note.textContent = window.ApexErrorText(err, T("k.java_unusable", "That file is not a usable Java.")); });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-java-auto], #java-auto"), function (auto) {
      if (auto.getAttribute("data-bound") === "1") return;
      auto.setAttribute("data-bound", "1");
      auto.addEventListener("click", function () {
        desktop.java.auto().then(function (res) { paint(res, T("k.detected", "Detected")); if (window.ApexEngine) window.ApexEngine.toast(T("k.java_reset", "Java detection reset.")); }).catch(function () {});
      });
    });
  }
  refreshJavaNote();
  document.addEventListener("apex:language", refreshJavaNote);

  // -------------------------------------- Microsoft sign-in configuration
  function refreshMsNote() {
    var note = document.getElementById("ms-config-note");
    if (!note) return;
    note.textContent = T("k.checking", "Checking...");
    var desktop = window.apexDesktop;
    if (!desktop || !desktop.auth) {
      note.textContent = T("k.ms_needs_desktop_offline", "Microsoft sign-in needs the desktop app. Offline play works.");
      return;
    }
    var setBtn = document.getElementById("ms-set-client-id");
    if (setBtn) {
      setBtn.addEventListener("click", function () {
        // this block lives in its own closure, so the helper is reached on window
        (window.ApexAskText || function () { return Promise.resolve(null); })({
          title: T("k.ms_id_title", "Microsoft sign-in"),
          note: T("k.ms_id_prompt", "Azure application (client) id for Microsoft sign-in (leave empty to clear):"),
          label: T("k.ms_id_label", "Application (client) id"),
          okText: T("k.save", "Save"),
          cancelText: T("k.cancel", "Cancel")
        }).then(function (id) {
        if (id === null) return;                 // cancelled
        desktop.auth.setClientId(String(id).trim()).then(function (res) {
          if (res && res.ok) {
            var cfg = (res && res.config) || {};
            if (cfg.configured) {
              note.removeAttribute("data-warn");
              note.textContent = T("k.ms_id_saved", "Saved. Microsoft sign-in is configured - try the account panel.");
              if (window.ApexEngine) window.ApexEngine.toast(T("k.t_ms_saved", "Microsoft client id saved."));
            } else {
              note.setAttribute("data-warn", "1");
              note.textContent = T("k.ms_id_cleared", "Cleared. Microsoft sign-in not configured. Offline play works now.");
              if (window.ApexEngine) window.ApexEngine.toast(T("k.t_ms_cleared", "Microsoft client id cleared."));
            }
          } else {
            note.textContent = res && res.error ? window.ApexErrorText(res.error, T("k.ms_id_rejected", "That client id was not accepted.")) : T("k.ms_id_rejected", "That client id was not accepted.");
            note.setAttribute("data-warn", "1");
          }
        }).catch(function (err) {
          note.textContent = window.ApexErrorText(err, T("k.ms_id_save_failed", "Could not save the client id."));
        });
        });
      });
    }
    desktop.auth.status().then(function (res) {
      var cfg = (res && res.config) || {};
      if (cfg.configured) {
        var id = String(cfg.microsoftClientId || "");
        note.textContent = T("k.ms_configured_full", "Configured - Azure client id {id}. Sign in from the account panel.").replace("{id}", id.slice(0, 4) + "..." + id.slice(-4));
      } else {
        note.textContent = T("k.ms_howto", "Microsoft sign-in needs your own app id: press Set client id and paste the Application (client) id of an Azure app you own (portal.azure.com -> App registrations -> your app), allow public client flows, then sign in from the account panel. Offline play works now.");
        note.setAttribute("data-warn", "1");
      }
    }).catch(function () {
      note.textContent = T("k.ms_read_failed", "Could not read the sign-in configuration. Offline play works.");
    });
  }
  refreshMsNote();
  document.addEventListener("apex:language", refreshMsNote);

  // ------------------------------- manual: put APEX Menu in this profile now
  (function () {
    var btn = document.getElementById("install-apex-menu");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var desktop = window.apexDesktop;
      if (!desktop || !desktop.mods || !desktop.mods.installBundled) { toast(T("k.t_needs_desktop", "Needs the desktop app.")); return; }
      var p = window.ApexProfile && window.ApexProfile.active();
      if (!p) { toast(T("k.t_pick_profile", "Pick a profile first.")); return; }
      btn.disabled = true;
      btn.textContent = T("k.installing_dots2", "Installing...");
      desktop.mods.installBundled({ gameVersion: p.version, loader: p.loader, profileId: p.id }).then(function (res) {
        btn.disabled = false;
        if (res && res.ok) {
          var n = (res.added || []).length;
          var r = (res.replaced || []).length;
          if ((res.moved || []).length) toast(fill(T("k.t_moved_old_menu", "Moved {n} older APEX Menu jar to mods-disabled"), { n: (res.moved || []).length }));
          // a skip is not always "up to date": a copy that failed was skipped too
          var badSkip = (res.skipped || []).filter(function (x) { return !/\(up to date\)|\(disabled by the user\)/.test(String(x)); });
          if (!n && !r && badSkip.length) {
            btn.textContent = T("k.install_menu", "Install APEX Menu");
            toast(fill(T("k.t_menu_not_copied", "APEX Menu was not copied: {why}"), { why: badSkip[0] }));
          } else {
            btn.textContent = n ? T("k.installed", "Installed") : (r ? T("k.updated_word", "Updated") : T("k.already_there", "Already there"));
            toast(n ? fill(T("k.t_menu_copied", "APEX Menu copied into {name}."), { name: p.name }) : (r ? fill(T("k.t_menu_updated", "APEX Menu updated in {name}."), { name: p.name }) : fill(T("k.t_menu_current", "APEX Menu is already up to date in {name}."), { name: p.name })));
          }
          document.dispatchEvent(new CustomEvent("apex:mods-changed"));
        } else {
          btn.textContent = T("k.install_menu", "Install APEX Menu");
          toast(fill(T("k.t_menu_copy_failed", "Could not copy APEX Menu: {why}"), { why: (res && res.error ? window.ApexErrorText(res.error, "unknown reason") : T("k.t_unknown_reason", "unknown reason")) }));
        }
      }).catch(function (err) {
        btn.disabled = false; btn.textContent = T("k.install_menu", "Install APEX Menu");
        toast(fill(T("k.t_menu_copy_failed", "Could not copy APEX Menu: {why}"), { why: window.ApexErrorText(err) }));
      });
    });
  })();

  // ------------------------------------------------- downloads search box
  var dlSearch = document.getElementById("downloads-search");
  if (dlSearch) {
    dlSearch.addEventListener("input", function () {
      var q = dlSearch.value.trim().toLowerCase();
      var list = document.getElementById("dl-list");
      if (!list) return;
      Array.prototype.forEach.call(list.querySelectorAll(".dl-row"), function (row) {
        row.hidden = !!q && row.textContent.toLowerCase().indexOf(q) === -1;
      });
    });
  }

  // ---------------------------------------------------------------- servers
  var serverList = document.getElementById("server-list");
  if (serverList) {
    var KEY = "apex.servers.v1";
    var serverCache = [];
    var readServers = function () { return serverCache; };
    var writeServers = function (list) {
      serverCache = list;
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
      var desktop = window.apexDesktop;
      if (desktop && desktop.prefs) desktop.prefs.set({ servers: list }).catch(function () {});
    };
    (function loadServers() {
      var desktop = window.apexDesktop;
      if (desktop && desktop.prefs) {
        desktop.prefs.get().then(function (res) {
          var list = (res && res.prefs && res.prefs.servers) || null;
          if (list) serverCache = list;
          else { try { serverCache = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { serverCache = []; } }
          paintServers();
        }).catch(function () {});
      } else {
        try { serverCache = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { serverCache = []; }
      }
    })();

    document.addEventListener("apex:language", function () { if (typeof paintServers === "function") paintServers(); });
    function savedServersText(n) {
      var ar = document.documentElement.lang === "ar";
      if (ar) {
        if (n === 1) return "سيرفر واحد محفوظ على الجهاز ده.";
        if (n === 2) return "سيرفرين محفوظين على الجهاز ده.";
        if (n <= 10) return fill("{n} سيرفرات محفوظة على الجهاز ده.", { n: n });
        return fill("{n} سيرفر محفوظ على الجهاز ده.", { n: n });
      }
      if (n === 1) return "1 server saved on this PC.";
      return fill("{n} servers saved on this PC.", { n: n });
    }


    var paintServers = function () {
      var list = readServers();
      serverList.innerHTML = "";
      list.forEach(function (srv, i) {
        var li = document.createElement("li");
        li.className = "row";
        li.setAttribute("data-server", String(i));
        li.className = "row row-server";
        li.setAttribute("data-server", String(i));
        li.innerHTML = '<span class="row-main"><span class="row-name"></span><span class="row-sub"></span></span>' +
          '<span class="row-meta"></span>' +
          '<span class="row-actions"><button class="btn" type="button" data-join-server="' + i + '"></button>' +
          '<button class="btn btn-quiet" type="button" data-remove-server="' + i + '"></button></span>';
        li.querySelector(".row-name").textContent = srv.name;
        li.querySelector(".row-sub").textContent = srv.address;
        li.querySelector("[data-join-server]").textContent = T("v.servers.join", "Join");
        li.querySelector("[data-remove-server]").textContent = T("v.servers.remove", "Remove");
        var meta = li.querySelector(".row-meta");
        var joinBtn = li.querySelector("[data-join-server]");
        meta.textContent = T("v.servers.checking", "checking...");
        // the number on this row is whatever the server answered just now. If it did not
        // answer, the row says that - it never falls back to a zero or a saved count -
        // and Join is disabled, because a button that can only fail is not a button.
        var setUnreachable = function () {
          meta.textContent = T("v.servers.unreachable", "could not reach the server");
          meta.classList.add("is-bad");
          joinBtn.disabled = true;
          joinBtn.classList.add("is-secondary");
          joinBtn.title = T("v.servers.join_unreachable", "The server did not answer, so joining cannot work.");
        };
        if (window.apexDesktop && window.apexDesktop.serverPing) {
          window.apexDesktop.serverPing({ address: srv.address }).then(function (res) {
            if (res && res.ok) {
              var bits = [];
              if (typeof res.ms === "number") bits.push(res.ms + " ms");
              if (res.players) bits.push(fill(T("v.servers.players", "{online}/{max} online"), { online: res.players.online, max: res.players.max }));
              meta.textContent = bits.join(" - ") || T("v.servers.answered", "answered");
              meta.classList.remove("is-bad");
            } else setUnreachable();
          }).catch(setUnreachable);
        } else {
          meta.textContent = "";
        }
        serverList.appendChild(li);
      });
      var note = document.getElementById("server-note");
      if (!note) {
        note = document.createElement("p");
        note.id = "server-note";
        note.className = "panel-note";
        serverList.parentNode.insertBefore(note, serverList.nextSibling);
      }
      // count what is actually on the list, not what a cache said: the two disagreed
      // once and the note read "no servers saved" under two saved rows
      var shown = serverList.children.length;
      note.textContent = shown ? savedServersText(shown)
        : T("v.servers.empty", "No servers saved yet. Add one with its address (for example mc.hypixel.net).");
    };

    var dlg = document.getElementById("server-dialog");
    var nameIn = document.getElementById("server-name");
    var addrIn = document.getElementById("server-address");
    var dlgErr = document.getElementById("server-error");
    function openServerDialog() {
      if (!dlg) return;
      if (nameIn) nameIn.value = "";
      if (addrIn) addrIn.value = "";
      if (dlgErr) { dlgErr.hidden = true; dlgErr.textContent = ""; }
      dlg.hidden = false;
      if (addrIn) addrIn.focus();
    }
    function closeServerDialog() { if (dlg) dlg.hidden = true; }

    var addServer = document.getElementById("add-server");
    if (addServer) {
      addServer.addEventListener("click", function (e) { e.preventDefault(); openServerDialog(); });
    }
    var saveServer = document.getElementById("server-save");
    if (saveServer) {
      saveServer.addEventListener("click", function () {
        var address = (addrIn && addrIn.value || "").trim();
        var name = (nameIn && nameIn.value || "").trim() || address;
        if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(address)) {
          if (dlgErr) { dlgErr.textContent = T("k.server_bad_address", "That does not look like a server address (for example mc.example.net or play.example.net:25565)."); dlgErr.hidden = false; }
          return;
        }
        var list = readServers();
        list.push({ name: name, address: address });
        writeServers(list);
        paintServers();
        closeServerDialog();
        toast(fill(T("k.t_saved", "Saved {name}."), { name: name }));
      });
    }
    var cancelServer = document.getElementById("server-cancel");
    if (cancelServer) cancelServer.addEventListener("click", closeServerDialog);
    if (dlg) {
      dlg.addEventListener("click", function (e) { if (e.target === dlg) closeServerDialog(); });
    }
    serverList.addEventListener("click", function (e) {
      var join = e.target.closest("[data-join-server]");
      if (join) {
        var srv = readServers()[Number(join.getAttribute("data-join-server"))];
        if (!srv) return;
        window.ApexJoinServer = srv.address;
        if (navigator.clipboard) { try { navigator.clipboard.writeText(srv.address); } catch (err) {} }
        toast(fill(T("k.t_joining", "Joining {name} - the address is on the clipboard too."), { name: srv.name }));
        var play = document.getElementById("play-button");
        route("home");
        if (play) setTimeout(function () { play.click(); }, 250);
        return;
      }
      var rm = e.target.closest("[data-remove-server]");
      if (!rm) return;
      var i = Number(rm.getAttribute("data-remove-server"));
      var list = readServers();
      var gone = list.splice(i, 1)[0];
      writeServers(list);
      paintServers();
      if (gone) toast(fill(T("k.t_removed", "Removed {name}."), { name: gone.name }));
    });

    var sSearch = document.getElementById("servers-search");
    if (sSearch) {
      sSearch.addEventListener("input", function () {
        var q = sSearch.value.trim().toLowerCase();
        Array.prototype.forEach.call(serverList.querySelectorAll(".row"), function (row) {
          row.hidden = q && row.textContent.toLowerCase().indexOf(q) === -1;
        });
      });
    }
    paintServers();
  }

  // ------------------------------------------------------- memory for the game
  var memSel = document.getElementById("settings-memory");
  // What the machine actually has decides what may be offered. A flat 4 GB on a
  // 4 GB laptop is the launcher asking for more memory than exists, and the game
  // then cannot start. Two GB stay with the system, and the list stops at the
  // machine's own size.
  function apexMemoryPlan(totalMb) {
    var totalGb = Math.max(1, Math.floor((Number(totalMb) || 0) / 1024));
    var totalShown = Math.round((Number(totalMb) || 0) / 1024 * 10) / 10;
    // a machine at or under 3 GB gets the smallest setting and a plain warning:
    // there is nothing honest to offer above what it has
    // On a small machine the old numbers were a promise it could not keep: a 1.9 GB
    // box was offered 2 GB and the game was killed at 1200 MB. Ask for a share of
    // what is really there, never more than it has.
    var maxGb = totalGb <= 3 ? Math.max(1, totalGb) : Math.min(8, totalGb - 2);
    var pick = totalGb <= 3
      ? Math.max(1, Math.min(maxGb, Math.floor((totalShown || totalGb) * 0.6)))
      : Math.min(maxGb, Math.max(2, Math.round(totalGb / 2)));
    return { totalGb: totalGb, totalShown: totalShown || totalGb, maxGb: maxGb, pick: pick, tight: totalGb <= 3 };
  }
  function apexPaintMemory(plan, savedMb) {
    if (!memSel) return;
    var values = [];
    for (var gb = 2; gb <= plan.maxGb; gb += 2) values.push(gb);
    if (values[values.length - 1] !== plan.maxGb) values.push(plan.maxGb);
    memSel.innerHTML = "";
    values.forEach(function (v) {
      var o = document.createElement("option");
      o.value = String(v);
      o.textContent = v + " GB";
      memSel.appendChild(o);
    });
    var asked = savedMb ? Math.round(Number(savedMb) / 1024) : plan.pick;
    var wanted = asked;
    var overridden = asked > plan.maxGb;
    if (values.indexOf(wanted) === -1) {
      wanted = values.reduce(function (best, v) {
        var d = Math.abs(v - wanted);
        var bd = Math.abs(best - wanted);
        return d < bd || (d === bd && v > best) ? v : best;
      }, values[0]);
    }
    memSel.value = String(wanted);
    if (!savedMb) {
      localStorage.setItem("apex.memoryMb", String(wanted * 1024));
      if (window.apexDesktop && window.apexDesktop.prefs) window.apexDesktop.prefs.set({ memoryMb: wanted * 1024 }).catch(function () {});
    }
    var note = document.querySelector('[data-i18n="v.settings.memory.note"]');
    if (note) {
      // never show a number the launch will quietly change: if the machine cannot
      // hold what was saved, the screen says the value it will actually use and why
      if (overridden) {
        note.textContent = fill(T("k.mem_capped", "Set to {wanted} GB: this machine has {total} GB of RAM, and {max} GB is the most the game can be given. The saved {asked} GB would have been reduced at launch anyway."), { wanted: wanted, total: plan.totalShown, max: plan.maxGb, asked: asked });
      } else if (plan.tight) {
        note.textContent = fill(T("k.mem_tight", "Allocated to the game. This machine has about {total} GB of RAM, which is less than Minecraft needs. {max} GB is the most it can be given and the game may still struggle."), { total: plan.totalShown, max: plan.maxGb });
      } else {
        note.textContent = fill(T("k.mem_plan", "Allocated to the game. This machine has {total} GB, so {max} GB is the most the game can be given."), { total: plan.totalGb, max: plan.maxGb });
      }
    }
  }
  if (memSel) {
    var savedMem = parseInt(localStorage.getItem("apex.memoryMb") || "0", 10);
    var memPlan = null;
    var memSaved = savedMem || 0;
    var paint = function () {
      if (memPlan) apexPaintMemory(memPlan, memSaved);
    };
    if (window.apexDesktop && window.apexDesktop.info) {
      window.apexDesktop.info().then(function (info) {
        window.__apexTotalMb = info && info.totalMemoryMb;
        window.__apexInfo = info;
        if (info && info.logsDir) window.__apexLogPath = String(info.logsDir).replace(/[\\/]$/, '') + (info.platform === 'win32' ? '\\' : '/') + 'launcher.log';
        memPlan = apexMemoryPlan(info && info.totalMemoryMb);
        window.__apexMemPlan = memPlan;
        return window.apexDesktop.prefs ? window.apexDesktop.prefs.get().catch(function () { return null; }) : null;
      }).then(function (res) {
        var fromFile = res && res.prefs && res.prefs.memoryMb;
        if (fromFile) {
          memSaved = fromFile;
          localStorage.setItem("apex.memoryMb", String(fromFile));
        }
        paint();
      }).catch(function () {
        memPlan = apexMemoryPlan(0);
        window.__apexMemPlan = memPlan;
        paint();
      });
    } else {
      memPlan = apexMemoryPlan(0);
      paint();
    }
    memSel.addEventListener("change", function () {
      var gb = parseInt(memSel.value, 10) || (memPlan ? memPlan.pick : 2);
      if (memPlan && gb > memPlan.maxGb) gb = memPlan.maxGb;
      memSaved = gb * 1024;
      localStorage.setItem("apex.memoryMb", String(gb * 1024));
      if (window.apexDesktop && window.apexDesktop.prefs) window.apexDesktop.prefs.set({ memoryMb: gb * 1024 }).catch(function () {});
      if (window.ApexEngine && window.ApexEngine.state && window.ApexEngine.state.settings) {
        window.ApexEngine.state.settings.memory = gb + " GB";
        if (window.ApexEngine.save) window.ApexEngine.save();
      }
      toast(fill(T("k.t_ram", "The game will use {gb} GB of RAM."), { gb: gb }));
    });
  }

  // -------------------------------------------------- real .jar import (both)
  Array.prototype.forEach.call(
    document.querySelectorAll('[data-action="add-mod-file"], [data-action="import-mod"]'),
    function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        var desktop = api();
        if (!desktop || !desktop.mods || !desktop.mods.importJars) { toast(T("k.t_add_needs_desktop", "Adding mod files needs the desktop app.")); return; }
        btn.setAttribute("data-busy", "1");
        desktop.mods.importJars({ gameVersion: currentVersion(), profileId: (window.ApexProfile && window.ApexProfile.active() || {}).id || null }).then(function (res) {
          btn.removeAttribute("data-busy");
          if (!res || res.canceled) return;
          if (res.ok) {
            var n = (res.imported || []).length;
            toast(n ? fill(T("k.t_files_added", "Added {n} mod files to {ver}."), { n: n, ver: currentVersion() }) : T("k.t_no_jars_added", "No .jar files were added."));
            document.dispatchEvent(new CustomEvent("apex:mods-changed"));
          } else {
            toast(fill(T("k.t_could_not_add", "Could not add the file: {why}"), { why: window.ApexErrorText(res.error, "unknown reason") }));
          }
        }).catch(function (err) { btn.removeAttribute("data-busy"); toast(fill(T("k.t_could_not_add", "Could not add the file: {why}"), { why: window.ApexErrorText(err) })); });
      });
    }
  );
})();

/* ============================================================ profiles
   A profile is a name + a Minecraft version + a loader. It owns its folder, so
   its mods, config and saves never mix with another profile's. */
(function () {
  var desktop = window.apexDesktop;
  if (!desktop || !desktop.prefs) return;

  var state = { profiles: [], activeId: null };
  var select = document.getElementById("version-select");
  var dlg = document.getElementById("profile-dialog");
  var nameIn = document.getElementById("profile-name");
  var verIn = document.getElementById("profile-version");
  var loaderIn = document.getElementById("profile-loader");
  var errEl = document.getElementById("profile-error");

  // ---- the dialog, opened by an Install press that has no profile ---------
  var installAsk = null;

  function setDialogMode(forInstall) {
    var title = document.getElementById("profile-title");
    var note = document.getElementById("profile-note");
    var saveBtnEl = document.getElementById("profile-save");
    if (title) {
      title.textContent = forInstall
        ? T("k.pf_need_title", "A profile is needed before adding mods")
        : T("dialog.profile.title", "New profile");
    }
    if (note) {
      note.textContent = forInstall
        ? T("k.pf_need_note", "A profile is the folder your mods go into, so the launcher needs one before the first mod.")
        : T("dialog.profile.note", "A profile has its own mods, config and saves. Nothing is shared with other profiles.");
    }
    if (saveBtnEl) {
      saveBtnEl.textContent = forInstall
        ? T("k.pf_need_create", "Create it and install")
        : T("dialog.profile.create", "Create profile");
    }
  }

  // the version on offer is the one the library is filtered by: a profile on
  // another version cannot run the mod that was just pressed
  function fillVersions(want) {
    function settle() {
      if (!verIn) return;
      if (want && !Array.prototype.some.call(verIn.options, function (o) { return o.value === want; })) {
        var o = document.createElement("option");
        o.value = want;
        o.textContent = want;
        verIn.insertBefore(o, verIn.firstChild);
      }
      if (want) verIn.value = want;
    }
    if (verIn && verIn.options.length) { settle(); return; }
    desktop.versionsList().then(function (data) {
      var rel = (data.versions || []).filter(function (v) { return v.type === "release"; }).slice(0, 60);
      if (verIn) verIn.innerHTML = rel.map(function (v) { return '<option value="' + v.id + '">' + v.id + "</option>"; }).join("");
      settle();
    }).catch(function () { settle(); });
  }

  function needForInstall(version) {
    return new Promise(function (resolve) {
      if (!dlg) { resolve(null); return; }
      installAsk = resolve;
      if (nameIn) nameIn.value = "";
      if (errEl) { errEl.hidden = true; errEl.textContent = ""; }
      setDialogMode(true);
      fillVersions(version);
      dlg.hidden = false;
      if (nameIn) nameIn.focus();
    });
  }

  // ---- a profile with no loader, asked for by an INSTALL press -------------
  // Converting is a change to his profile, so it is said in one line first and it
  // never converts into a version that has no Fabric build.
  var loaderAsk = null;

  function askForLoader(version) {
    return new Promise(function (resolve) {
      var d = document.getElementById("loader-dialog");
      if (!d) { resolve(false); return; }
      loaderAsk = resolve;
      var note = document.getElementById("loader-note");
      var err = document.getElementById("loader-error");
      var ok = document.getElementById("loader-confirm");
      var cancel = document.getElementById("loader-cancel");
      var p = active();
      var v = (p && p.version) || version || "";
      if (note) note.textContent = fill(T("k.loader_note", "This profile is vanilla, so nothing in it can load mods. Converting it to Fabric lets the mod work, and the Minecraft version stays {ver}."), { ver: v });
      if (err) { err.hidden = true; err.textContent = ""; }
      if (ok) { ok.hidden = false; ok.textContent = T("k.loader_convert", "Convert to Fabric and install"); }
      if (cancel) cancel.hidden = false;
      d.hidden = false;

      function done(v2) { d.hidden = true; loaderAsk = null; resolve(v2); }

      if (cancel) cancel.onclick = function () { done(false); };
      if (ok) ok.onclick = function () {
        var bridge = window.apexDesktop && window.apexDesktop.mods;
        if (!bridge || !bridge.fabricFor) { if (err) { err.textContent = T("k.loader_cannot_check", "The launcher cannot check Fabric for this version right now."); err.hidden = false; } return; }
        if (ok) ok.disabled = true;
        bridge.fabricFor(v).then(function (res) {
          if (ok) ok.disabled = false;
          if (res && res.ok) {
            var prof = active();
            if (!prof) { done(false); return; }
            prof.loader = "fabric";
            var next = (state.profiles || []).map(function (x) { return x.id === prof.id ? prof : x; });
            persist(next, prof.id).then(function (saved) {
              state.profiles = saved;
              done(true);
              document.dispatchEvent(new CustomEvent("apex:profile-changed", { detail: { id: prof.id } }));
            }).catch(function (e) {
              if (err) { err.textContent = fill(T("k.loader_could_not_save", "The profile could not be saved: {why}"), { why: window.ApexErrorText(e) }); err.hidden = false; }
            });
            return;
          }
          // no Fabric for this version: offer the nearest ones that have it
          var near = (res && res.nearest) || [];
          if (!near.length) {
            if (err) { err.textContent = fill(T("k.loader_none", "Minecraft {ver} has no Fabric build, so this profile cannot take mods. Pick a version that has one in the version bar."), { ver: v }); err.hidden = false; }
            return;
          }
          if (err) { err.textContent = fill(T("k.loader_nearest", "Minecraft {ver} has no Fabric build. The nearest versions that do: {list}"), { ver: v, list: near.join(" / ") }); err.hidden = false; }
          if (ok) ok.hidden = true;
          near.forEach(function (nv, i) {
            var b = document.createElement("button");
            b.className = "btn";
            b.type = "button";
            b.textContent = fill(T("k.loader_switch_to", "Switch to {ver}"), { ver: nv });
            b.onclick = function () {
              var prof = active();
              if (!prof) { done(false); return; }
              prof.loader = "fabric";
              prof.version = nv;
              var next = (state.profiles || []).map(function (x) { return x.id === prof.id ? prof : x; });
              persist(next, prof.id).then(function (saved) {
                state.profiles = saved;
                done(true);
                document.dispatchEvent(new CustomEvent("apex:profile-changed", { detail: { id: prof.id } }));
              }).catch(function (e) {
                if (err) { err.textContent = fill(T("k.loader_could_not_save", "The profile could not be saved: {why}"), { why: window.ApexErrorText(e) }); err.hidden = false; }
              });
            };
            var actions = d.querySelector(".dialog-actions");
            if (actions) actions.insertBefore(b, actions.firstChild);
          });
        }).catch(function () {
          if (ok) ok.disabled = false;
          if (err) { err.textContent = T("k.loader_cannot_check", "The launcher cannot check Fabric for this version right now."); err.hidden = false; }
        });
      };
    });
  }

  function answerInstall(prof) {
    if (!installAsk) return;
    var resolve = installAsk;
    installAsk = null;
    setDialogMode(false);
    resolve(prof);
  }

  function toast(msg) { if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(msg); }
  function active() {
    for (var i = 0; i < state.profiles.length; i += 1) if (state.profiles[i].id === state.activeId) return state.profiles[i];
    return null;
  }
  /* A profile write must never delete a profile the user did not delete.
     prefs:set on the main side merges the patch into the file, so sending the
     whole profiles array replaces it - and state.profiles is only as good as
     the last load. A PLAY pressed before the first load answered, or after a
     failed one, would have written an empty array over every profile he has
     made, taking its mods, config and saves with it. This re-reads the file and
     merges by id, so a write only ever adds or updates the profiles it names. */
  function humanError(e) { return window.ApexErrorText(e); }
  function saySaveFailed(e) {
    var msg = window.ApexErrorText(e, "the profile list could not be saved");
    if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(fill(T("k.t_profile_not_remembered", "This profile will not be remembered: {why}"), { why: msg }));
  }

  function persist(nextProfiles, activeId) {
    return desktop.prefs.get().then(function (res) {
      var prefs = (res && res.prefs) || {};
      var onDisk = Array.isArray(prefs.profiles) ? prefs.profiles : [];
      var byId = {};
      var order = [];
      onDisk.concat(nextProfiles || []).forEach(function (p) {
        if (!p || !p.id) return;
        if (!byId[p.id]) order.push(p.id);
        byId[p.id] = p;
      });
      var merged = order.map(function (id) { return byId[id]; });
      // state.profiles is set by the caller, and only after this resolves: a
      // write the file refused must not leave a profile in memory that PLAY can
      // start. It did, and the rejected profile became the active one, so PLAY
      // made game/profiles/<id> - a folder nothing had ever recorded.
      var active = activeId;
      if (active === undefined) active = state.activeId;
      return desktop.prefs.set({ profiles: merged, activeProfile: active }).then(function (res) {
        // prefs:set answers {ok:false} when the file could not be written; that
        // is a failed save, not a quiet success
        if (res && res.ok === false) throw new Error(window.ApexErrorText(res.error, "the profile file could not be written"));
        return merged;
      });
    }).catch(function (e) {
      // A failed write is not a success. This used to resolve with whatever was
      // in memory, so the dialog said "Profile created" over a file that never
      // took it. It rejects now, and each caller says what actually happened.
      throw new Error(window.ApexErrorText(e, "the profile list could not be saved"));
    });
  }

  // ids end in a 4-digit clock suffix, which comes round every ~28 minutes: two
  // profiles made that far apart could land on the same game folder, and the
  // older one would be silently overwritten
  function uniqueId(base) {
    var slug = String(base || "profile").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "profile";
    var id = slug + "-" + Date.now().toString(36).slice(-4);
    var n = 0;
    while (state.profiles.some(function (p) { return p.id === id; })) {
      n += 1;
      id = slug + "-" + Date.now().toString(36).slice(-4) + "-" + n;
    }
    return id;
  }

  /* An imported profile joins the list through the same merge as every other
     write, so importing before the first load cannot replace what is on disk. */
  function importProfile(prof) {
    if (!prof || !prof.id) return Promise.resolve(null);
    return load().then(function () {
      var exists = state.profiles.some(function (x) { return x.id === prof.id; });
      var next = exists
        ? state.profiles.map(function (x) { return x.id === prof.id ? prof : x; })
        : state.profiles.concat([prof]);
      return persist(next, prof.id).then(function (saved) {
        // only a write that took it puts the import in the list and makes it active
        state.profiles = saved;
        state.activeId = prof.id;
        return saved;
      });
    });
  }

  /* A first launch has no profile yet, and a profile is the only thing that
     tells the launcher which loader to build. Without one PLAY started vanilla
     and no mod was loaded, while the bar said Fabric. This settles the profile
     the screen is already showing - same version, Fabric - and saves it, so the
     next launch, the mods screen and the launch all name the same thing.
     It answers with a promise because it waits for the stored profiles first. */
  function ensureForLaunch(hint) {
    return load().then(function () {
      var p = active();
      if (p) return p;
      var want = String(hint || "").trim();
      if (want.indexOf("profile:") === 0) {
        // The picker shows a profile entry by default even when nothing is
        // active - a paint artifact, not a choice. A real pick goes through the
        // change handler, which makes the profile active before PLAY is asked,
        // so reaching here with "profile:<id>" means "this version, no profile".
        var pid = want.slice(8);
        var hit = null;
        for (var a = 0; a < state.profiles.length; a += 1) {
          if (state.profiles[a].id === pid) { hit = state.profiles[a]; break; }
        }
        want = hit ? String(hit.version || "") : "";
      }
      if (!want && select && select.value && String(select.value).indexOf("profile:") !== 0) want = String(select.value);
      if (!want) want = String(window.__apexLatest || "");
      if (!want) return null;
      // A Fabric profile for this version is the one to reuse: reusing a vanilla
      // one would start the game with no mods while the button says PLAY. A
      // duplicate profile costs a folder; a modless launch costs trust, so when
      // only a non-Fabric profile exists a Fabric one is made beside it.
      var fabricForVersion = null;
      for (var b = 0; b < state.profiles.length; b += 1) {
        if (state.profiles[b].version === want && state.profiles[b].loader === "fabric") { fabricForVersion = state.profiles[b]; break; }
      }
      if (fabricForVersion) {
        state.activeId = fabricForVersion.id;
        var reuse = fabricForVersion;
        return persist(state.profiles, reuse.id).then(function (saved) { state.profiles = saved; applyActive(); return reuse; })
          .catch(function (e) { saySaveFailed(e); return reuse; });
      }
      // The id is derived from the version, not from the clock: when the profile
      // list cannot be written, every PLAY would otherwise make a new folder with
      // the mod copied into it and none of them recorded anywhere.
      var made = { id: "fabric-" + String(want).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), name: "Fabric " + want, version: want, loader: "fabric", createdAt: Date.now() };
      // deliberate: the launch goes ahead on this profile's deterministic folder
      // even when the list cannot be written, and saySaveFailed tells the screen.
      // The id is derived from the version, so a failed save cannot make a second
      // folder on the next PLAY.
      var nextList = state.profiles.concat([made]);
      state.profiles = nextList;
      state.activeId = made.id;
      return persist(nextList, made.id).then(function (saved) {
        state.profiles = saved;
        return desktop.versionsList().catch(function () { return {}; });
      }).then(function (data) {
        paintSelect((data && data.versions) || []);
        applyActive();
        return made;
      }).catch(function (e) {
        // the launch still goes ahead on the profile's own deterministic folder,
        // but the screen is told the list was not saved
        saySaveFailed(e);
        return made;
      });
    });
  }

  window.ApexProfile = { active: active, list: function () { return state.profiles.slice(); }, ensureForLaunch: ensureForLaunch, needForInstall: needForInstall, askForLoader: askForLoader };
  window.ApexProfileImport = importProfile;

  function save(patch) {
    return desktop.prefs.set(patch).catch(function () {});
  }

  function paintChip() {
    var p = active();
    // The profile line belongs in the bottom bar's own label slot. A second
    // floating element there drew the text on top of the version select.
    var label = document.getElementById("profile-chip") || document.querySelector(".bottombar .version-label");
    if (!label) {
      label = document.createElement("div");
      label.id = "profile-chip";
      label.className = "profile-chip";
      var picker = document.getElementById("version-picker");
      if (picker && picker.parentNode) picker.parentNode.insertBefore(label, picker);
    }
    if (p) {
      var loaderName = p.loader ? (p.loader.charAt(0).toUpperCase() + p.loader.slice(1)) : "Vanilla";
      var loaded = window.ApexModsLoaded;
      // the profile name already carries the version in the default profile:
      // printing it twice made the bar look like two different installs
      var verTail = p.name.indexOf(p.version) === -1 ? " · " + p.version : "";
      label.textContent = p.name + verTail + " · " + loaderName + (typeof loaded === "number" ? " · " + loaded + T("k.mods_suffix", " mods") : "");
      label.hidden = false;
    } else {
      // No profile: show what the pill is actually on, so the line above it
      // never contradicts the selection.
      var sel = document.getElementById("version-select");
      var v = sel ? String(sel.value || "") : "";
      var loaderSel = document.getElementById("dm-loader-select");
      var ld = loaderSel && loaderSel.value ? loaderSel.value : "Fabric";
      ld = ld.charAt(0).toUpperCase() + ld.slice(1);
      // the dropdown beside it already names the version: this line says the
      // loader only, instead of printing the same selection twice
      label.textContent = (v && v.indexOf("profile:") !== 0 ? ld : "");
      label.hidden = !label.textContent;
    }
    var title = document.querySelector('.view[data-view="installed-mods"] .v3-title');
    if (title) title.textContent = p ? T("k.mods_word", "MODS") + " · " + p.name : T("k.mods_manager", "MODS MANAGER / LIBRARY");
  }

  function paintSelect(versions) {
    if (!select) return;
    var html = "";
    if (state.profiles.length) {
      html += '<optgroup label="' + T("k.profiles", "Profiles") + '">';
      state.profiles.forEach(function (p) {
        html += '<option value="profile:' + p.id + '"' + (p.id === state.activeId ? " selected" : "") + ">" +
          p.name + "</option>";
      });
      html += "</optgroup>";
    }
    html += '<optgroup label="' + T("k.versions_word", "Versions") + '">';
    // official releases only: a snapshot in this list is a version he can pick
    // and then cannot play with any mod at all
    (versions || []).filter(function (v) { return v.type === "release"; }).slice(0, 40).forEach(function (v) {
      html += '<option value="' + v.id + '">' + T("k.release", "Release") + " " + v.id + "</option>";
    });
    html += "</optgroup>";
    select.innerHTML = html;
    if (state.activeId) select.value = "profile:" + state.activeId;
    else {
      // no profile is active, so the picker must show a version: leaving it on
      // the first profile option said "this profile" when nothing was chosen
      var want = String(state.gameVersion || window.__apexLatest || "");
      var found = false;
      for (var k = 0; k < select.options.length; k += 1) {
        if (select.options[k].value === want) { select.value = want; found = true; break; }
      }
      if (!found) {
        for (var m = 0; m < select.options.length; m += 1) {
          if (String(select.options[m].value).indexOf("profile:") !== 0) { select.value = select.options[m].value; break; }
        }
      }
    }
  }

  function applyActive() {
    var p = active();
    if (!p) { paintChip(); return; }
    var dmVersion = document.getElementById("dm-version-select");
    var dmLoader = document.getElementById("dm-loader-select");
    if (dmVersion) dmVersion.value = p.version;
    if (dmLoader && p.loader) dmLoader.value = p.loader;
    if (window.ApexSetVersion) window.ApexSetVersion(p.version);
    if (window.ApexRefreshModFilters) window.ApexRefreshModFilters();
    paintChip();
    document.dispatchEvent(new CustomEvent("apex:profile", { detail: p }));
  }

  var loadPromise = null;
  function load() {
    if (loadPromise) return loadPromise;
    // a rejected prefs.get used to leave the session believing there are no
    // profiles, and the next write then made that true
    loadPromise = desktop.prefs.get().then(function (res) {
      var prefs = (res && res.prefs) || {};
      state.profiles = Array.isArray(prefs.profiles) ? prefs.profiles : [];
      // No stored choice means no active profile. Falling back to the first one
      // silently made a Vanilla profile the active one, and PLAY then started the
      // game with no mods while the bar said Fabric.
      state.activeId = prefs.activeProfile || null;
      state.loaded = true;
      return desktop.versionsList().catch(function () { return {}; });
    }).then(function (data) {
      paintSelect((data && data.versions) || []);
      applyActive();
    }).catch(function (e) {
      state.loadError = e && e.message ? e.message : String(e);
      if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(fill(T("k.t_could_not_read_profiles", "Could not read the profile list: {why}"), { why: humanError(e) }));
      paintChip();
    });
    return loadPromise;
  }

  // ---- create a profile -------------------------------------------------
  var newBtn = document.getElementById("new-profile");
  if (newBtn) newBtn.addEventListener("click", function () {
    if (!dlg) return;
    answerInstall(null);
    setDialogMode(false);
    if (nameIn) nameIn.value = "";
    if (errEl) { errEl.hidden = true; errEl.textContent = ""; }
    dlg.hidden = false;
    if (verIn && !verIn.options.length) {
      desktop.versionsList().then(function (data) {
        var rel = (data.versions || []).filter(function (v) { return v.type === "release"; }).slice(0, 60);
        verIn.innerHTML = rel.map(function (v) { return '<option value="' + v.id + '">' + v.id + "</option>"; }).join("");
      }).catch(function () {});
    }
    if (nameIn) nameIn.focus();
  });
  var cancelBtn = document.getElementById("profile-cancel");
  if (cancelBtn) cancelBtn.addEventListener("click", function () {
    if (dlg) dlg.hidden = true;
    answerInstall(null);
  });
  var saveBtn = document.getElementById("profile-save");
  if (saveBtn) saveBtn.addEventListener("click", function () {
    var name = (nameIn && nameIn.value || "").trim();
    var version = (verIn && verIn.value || "").trim();
    var loader = (loaderIn && loaderIn.value || "").trim();
    if (name.length < 2) {
      if (errEl) { errEl.textContent = T("k.f_name_short", "Give the profile a name (at least 2 characters)."); errEl.hidden = false; }
      return;
    }
    if (!version) {
      if (errEl) { errEl.textContent = T("k.f_pick_version", "Pick a Minecraft version."); errEl.hidden = false; }
      return;
    }
    if (saveBtn) saveBtn.disabled = true;
    // wait for the stored list before adding to it: a profile made before the
    // first load answered used to be written over a list that was not there yet
    load().then(function () {
      var id = uniqueId(name);
      // built beside the list, not pushed into it: a profile the file refuses
      // must not be the active one, or PLAY starts in a folder nobody recorded
      var nextList = (state.profiles || []).slice();
      var created = { id: id, name: name, version: version, loader: loader, createdAt: Date.now() };
      nextList.push(created);
      return persist(nextList, id).then(function (saved) {
        state.profiles = saved;
        state.activeId = id;
        if (dlg) dlg.hidden = true;
        return desktop.versionsList().catch(function () { return {}; });
      }).then(function (data) {
        paintSelect((data && data.versions) || []);
        applyActive();
        toast(fill(T("k.t_profile_created", "Profile {name} created - it starts with an empty mods folder."), { name: name }));
        document.dispatchEvent(new CustomEvent("apex:profile-changed", { detail: { id: id } }));
        // a profile made for a waiting install carries that install on, into it
        answerInstall(created);
      }).catch(function (e) {
        // the profile is in memory but not in the file: say that, do not close
        if (errEl) { errEl.textContent = fill(T("k.t_could_not_save_profile", "Could not save this profile: {why}"), { why: window.ApexErrorText(e) }); errEl.hidden = false; }
        toast(fill(T("k.t_could_not_save_profile", "Could not save this profile: {why}"), { why: window.ApexErrorText(e) }));
      });
    }).catch(function () {}).then(function () { if (saveBtn) saveBtn.disabled = false; });
  });

  // ---- switching --------------------------------------------------------
  if (select) {
    select.addEventListener("change", function () {
      var value = select.value || "";
      if (value.indexOf("profile:") === 0) {
        state.activeId = value.slice(8);
        save({ activeProfile: state.activeId }).then(function () { applyActive(); });
        document.dispatchEvent(new CustomEvent("apex:profile-changed", { detail: { id: state.activeId } }));
      } else {
        state.activeId = null;
        save({ activeProfile: null }).then(function () { paintChip(); });
        if (window.ApexSetVersion) window.ApexSetVersion(value);
      }
    });
  }

  document.addEventListener("apex:profile-cleared", function (e) {
    state.activeId = null;
    save({ activeProfile: null }).then(function () { paintChip(); });
    if (window.ApexSetVersion) window.ApexSetVersion((e.detail && e.detail.version) || "");
  });
  document.addEventListener("apex:profile", function (e) {
    var p = e.detail;
    var sel = document.getElementById("version-select");
    if (sel && p && sel.value !== "profile:" + p.id) sel.value = "profile:" + p.id;
  });

  window.ApexProfileBoot = load;
  load();
})();

/* ================================================ profile tools
   Performance mods, Optimize, Update all, Export / Import. Every number on
   this bar is read back from the mods folder on disk or from Modrinth, and a
   failed network call reports itself instead of blocking the game. */
(function () {
  var desktop = window.apexDesktop;
  var line = document.getElementById("perf-line");
  var count = document.getElementById("perf-count");
  var names = document.getElementById("perf-names");
  if (!line || !count) return;

  function toast(msg) { if (window.ApexEngine && window.ApexEngine.toast) window.ApexEngine.toast(msg); }
  function activeProfile() { return window.ApexProfile && window.ApexProfile.active(); }
  function api() { return desktop && desktop.mods ? desktop.mods : null; }

  function paint(status) {
    if (!status) return;
    var done = status.installedRequired || 0;
    var total = status.requiredTotal || 0;
    count.textContent = done + "/" + total;
    line.setAttribute("data-state", done === total ? "ok" : (done === 0 ? "none" : "partial"));
    var missing = (status.items || []).filter(function (i) { return i.required && !i.installed; }).map(function (i) { return i.name; });
    names.textContent = missing.length ? T("k.missing_prefix", "missing: " + missing.join(", ")) : T("k.perf_examples", "Sodium, Lithium, Ferrite Core, ImmediatelyFast");
    window.ApexPerfStatus = status;
  }

  window.ApexRefreshPerf = function () { try { refresh(); } catch (e) {} };

  function refresh() {
    var m = api();
    var p = activeProfile();
    if (!m || !m.perfStatus) { count.textContent = "-/-"; names.textContent = T("k.desktop_only", "desktop app only"); return Promise.resolve(null); }
    if (!p) { count.textContent = "0/0"; names.textContent = T("k.pick_profile_first", "pick a profile first"); return Promise.resolve(null); }
    return m.perfStatus({ profileId: p.id }).then(function (res) {
      if (res && res.ok) { paint(res); return res; }
      count.textContent = "-/-";
      names.textContent = (res && res.error) ? window.ApexErrorText(res.error, T("k.mods_folder_unreadable", "could not read the mods folder")) : T("k.mods_folder_unreadable", "could not read the mods folder");
      return null;
    }).catch(function (err) {
      names.textContent = window.ApexErrorText(err, T("k.mods_folder_unreadable", "could not read the mods folder"));
      return null;
    });
  }

  var installBtn = document.getElementById("perf-install");
  if (installBtn) {
    installBtn.addEventListener("click", function () {
      var m = api();
      var p = activeProfile();
      if (!m || !m.perfInstall) { toast(T("k.t_needs_desktop", "Needs the desktop app.")); return; }
      if (!p) { toast(T("k.t_pick_profile", "Pick a profile first.")); return; }
      installBtn.disabled = true;
      installBtn.textContent = T("k.installing_ell", "Installing…");
      m.perfInstall({ gameVersion: p.version, loader: p.loader || "fabric", profileId: p.id, includeOptional: false })
        .then(function (res) {
          installBtn.disabled = false;
          installBtn.textContent = T("k.install_missing", "Install missing");
          if (!res || !res.ok) { toast(fill(T("k.t_could_not_install", "Could not install: {why}"), { why: (res && res.error ? window.ApexErrorText(res.error, "unknown reason") : T("k.t_unknown_reason", "unknown reason")) })); return; }
          paint(res.status);
          var got = (res.installed || []).length;
          var failed = (res.failed || []).length;
          var moved = (res.moved || []).length;
          toast(fill(T("k.t_added_perf", "Added {n} performance mods to {name}."), { n: got, name: p.name }));
          if (moved) toast(fill(T("k.t_moved_copies", "Moved {n} older copies to mods-disabled"), { n: moved }));
          document.dispatchEvent(new CustomEvent("apex:mods-changed"));
        })
        .catch(function (err) {
          installBtn.disabled = false;
          installBtn.textContent = T("k.install_missing", "Install missing");
          toast(fill(T("k.t_could_not_install", "Could not install: {why}"), { why: window.ApexErrorText(err) }));
        });
    });
  }

  var optBtn = document.getElementById("optimize-btn");
  if (optBtn) {
    optBtn.addEventListener("click", function () {
      var m = api();
      var p = activeProfile();
      if (!m || !m.optimize) { toast(T("k.t_needs_desktop", "Needs the desktop app.")); return; }
      if (!p) { toast(T("k.t_pick_profile", "Pick a profile first.")); return; }
      optBtn.disabled = true;
      m.optimize({ profileId: p.id }).then(function (res) {
        optBtn.disabled = false;
        if (!res || !res.ok) { toast(fill(T("k.t_could_not_optimize", "Could not optimize: {why}"), { why: (res && res.error ? window.ApexErrorText(res.error, "unknown reason") : T("k.t_unknown_reason", "unknown reason")) })); return; }
        toast(res.backup ? fill(T("k.t_gfx_fps_backup", "Graphics set for FPS. Old options.txt saved as {name}"), { name: String(res.backup).split(/[\\/]/).pop() }) : T("k.t_gfx_fps_new", "Graphics set for FPS in a new options.txt."));
      }).catch(function (err) { optBtn.disabled = false; toast(fill(T("k.t_could_not_optimize", "Could not optimize: {why}"), { why: window.ApexErrorText(err) })); });
    });
  }

  var updBtn = document.getElementById("update-all-btn");
  if (updBtn) {
    updBtn.addEventListener("click", function () {
      var m = api();
      var p = activeProfile();
      if (!m || !m.checkUpdates) { toast(T("k.t_needs_desktop", "Needs the desktop app.")); return; }
      if (!p) { toast(T("k.t_pick_profile", "Pick a profile first.")); return; }
      updBtn.disabled = true;
      updBtn.textContent = T("k.checking_ell", "Checking…");
      m.checkUpdates({ gameVersion: p.version, loader: p.loader || "fabric", profileId: p.id }).then(function (res) {
        updBtn.disabled = false;
        updBtn.textContent = T("k.update_all_mods", "Update all mods");
        if (!res || !res.ok) { toast(fill(T("k.t_could_not_check", "Could not check: {why}"), { why: (res && res.error ? window.ApexErrorText(res.error, "unknown reason") : T("k.t_unknown_reason", "unknown reason")) })); return; }
        var list = res.updates || [];
        if (!list.length) {
          if (!res.checked) { toast(fill(T("k.t_nothing_checked", "Nothing could be checked for {ver}, so this is not a clean result. Try again."), { ver: p.version })); return; }
          toast(fill(T("k.t_all_newest", "Every installed mod is already the newest build for {ver} ({n} checked)."), { ver: p.version, n: res.checked })); return;
        }
        var lines = list.map(function (u) { return "• " + u.file + "  " + u.from + " → " + u.to; }).join("\n");
        if (!window.confirm("Update " + list.length + " mod" + (list.length === 1 ? "" : "s") + "?\n\n" + lines)) { toast(T("k.t_update_cancelled", "Update cancelled.")); return; }
        updBtn.disabled = true;
        updBtn.textContent = T("k.updating_ell", "Updating…");
        m.applyUpdates({ profileId: p.id, updates: list }).then(function (out) {
          updBtn.disabled = false;
          updBtn.textContent = T("k.update_all_mods", "Update all mods");
          var done = (out && out.done || []).length;
          var failed = (out && out.failed || []).length;
          toast(done ? fill(T("k.t_updated_mods", "Updated {n} mods{failed}."), { n: done, failed: failed ? T("k.t_update_failed_tail", ", {n} failed").split("{n}").join(String(failed)) : "" }) : T("k.t_update_none", "Nothing was updated."));
          document.dispatchEvent(new CustomEvent("apex:mods-changed"));
        }).catch(function (err) { updBtn.disabled = false; updBtn.textContent = T("k.update_all_mods", "Update all mods"); toast(fill(T("k.t_update_failed", "Update failed: {why}"), { why: window.ApexErrorText(err) })); });
      }).catch(function (err) { updBtn.disabled = false; updBtn.textContent = T("k.update_all_mods", "Update all mods"); toast(fill(T("k.t_could_not_check", "Could not check: {why}"), { why: window.ApexErrorText(err) })); });
    });
  }

  var expBtn = document.getElementById("export-profile");
  if (expBtn) {
    expBtn.addEventListener("click", function () {
      var m = api();
      var p = activeProfile();
      if (!m || !m.exportProfile) { toast(T("k.t_needs_desktop", "Needs the desktop app.")); return; }
      if (!p) { toast(T("k.t_pick_profile", "Pick a profile first.")); return; }
      expBtn.disabled = true;
      m.exportProfile({ profile: p }).then(function (res) {
        expBtn.disabled = false;
        if (!res || res.canceled) return;
        if (!res.ok) { toast(fill(T("k.t_export_failed", "Export failed: {why}"), { why: (res && res.error ? window.ApexErrorText(res.error, "unknown reason") : T("k.t_unknown_reason", "unknown reason")) })); return; }
        toast(fill(T("k.t_exported", "Exported {n} files ({mb} MB) to {path}"), { n: res.files, mb: Math.round(res.bytes / 1048576), path: res.path }));
      }).catch(function (err) { expBtn.disabled = false; toast(fill(T("k.t_export_failed", "Export failed: {why}"), { why: window.ApexErrorText(err) })); });
    });
  }

  var forgetBtn = document.getElementById("forget-game");
  if (forgetBtn) {
    forgetBtn.addEventListener("click", function () {
      var note = document.getElementById("forget-game-note");
      var bridge = window.apexDesktop && window.apexDesktop.forgetGame;
      if (!bridge) return;
      forgetBtn.disabled = true;
      bridge().then(function (res) {
        forgetBtn.disabled = false;
        // the launcher refuses when a game is really running: say that, do not
        // tell him it is safe to press PLAY over a live session
        if (!res || !res.ok) {
          var why = (res && res.code === "game-running")
            ? T("k.forget_game_running", "A game is running. Close it first.")
            : window.ApexErrorText(res && res.error, T("k.could_not_clear", "Could not clear it."));
          if (note) note.textContent = why;
          toast(why);
          return;
        }
        if (note) note.textContent = T("v.settings.forget_game.done", "Cleared. PLAY will start a game again.");
        toast(T("v.settings.forget_game.done", "Cleared. PLAY will start a game again."));
      }).catch(function (err) {
        forgetBtn.disabled = false;
        if (note) note.textContent = window.ApexErrorText(err, T("k.could_not_clear", "Could not clear it."));
      });
    });
  }

  var restartBtn = document.getElementById("restart-app");
  if (restartBtn) {
    restartBtn.addEventListener("click", function () {
      var note = document.getElementById("restart-note");
      var bridge = window.apexDesktop && window.apexDesktop.restart;
      if (!bridge) { toast(T("v.settings.restart_unsupported", "Restarting needs the desktop app.")); return; }
      restartBtn.disabled = true;
      if (note) note.textContent = T("v.settings.restarting", "Restarting...");
      bridge().then(function (res) {
        // the window is about to close: only then is a restart a restart
        if (res && res.ok && res.restarting) return;
        restartBtn.disabled = false;
        if (note) note.textContent = T("v.settings.restart_failed", "The launcher could not restart itself: {why}").replace("{why}", window.ApexErrorText(res && res.error, "no answer from the launcher"));
      }).catch(function (err) {
        restartBtn.disabled = false;
        if (note) note.textContent = T("v.settings.restart_failed", "The launcher could not restart itself: {why}").replace("{why}", window.ApexErrorText(err));
      });
    });
  }

  var impBtn = document.getElementById("import-profile");
  if (impBtn) {
    impBtn.addEventListener("click", function () {
      var m = api();
      if (!m || !m.importProfile) { toast(T("k.t_needs_desktop", "Needs the desktop app.")); return; }
      impBtn.disabled = true;
      m.importProfile().then(function (res) {
        impBtn.disabled = false;
        if (!res || res.canceled) return;
        if (!res.ok) { toast(fill(T("k.t_import_failed", "Import failed: {why}"), { why: (res && res.error ? window.ApexErrorText(res.error, "unknown reason") : T("k.t_unknown_reason", "unknown reason")) })); return; }
        var p = res.profile;
        // the imported profile joins the list through the same merge every other
        // write uses: an import before the first load must not replace the list
        return window.ApexProfileImport(p).then(function () {
          toast(fill(T("k.t_imported", "Imported {name} - reloading the profile list."), { name: p.name }));
          setTimeout(function () { window.location.reload(); }, 900);
        });
      }).catch(function (err) { impBtn.disabled = false; toast(fill(T("k.t_import_failed", "Import failed: {why}"), { why: window.ApexErrorText(err) })); });
    });
  }

  // First time a profile opens (or its first PLAY) the four required mods are
  // fetched once, in the background, and never again unless it is asked for.
  function autoInstall(p) {
    var m = api();
    if (!m || !m.perfInstall || !p) return;
    var key = "apex.perfAuto." + p.id;
    if (localStorage.getItem(key) === "1") return;
    // marked done only after it worked: a failed first attempt used to be final
    m.perfStatus({ profileId: p.id }).then(function (st) {
      if (st && st.ok && st.installedRequired >= st.requiredTotal) { paint(st); return; }
      m.perfInstall({ gameVersion: p.version, loader: p.loader || "fabric", profileId: p.id, includeOptional: false }).then(function (res) {
        if (res && res.ok) {
          try { localStorage.setItem(key, "1"); } catch (e0) {}
          paint(res.status);
          var got = (res.installed || []).length;
          if (got) {
            toast(fill(T("k.t_added_perf", "Added {n} performance mods to {name}."), { n: got, name: p.name }));
            document.dispatchEvent(new CustomEvent("apex:mods-changed"));
          }
        }
      }).catch(function () {});
    }).catch(function () {});
  }

  document.addEventListener("apex:profile", function (e) {
    refresh();
    autoInstall(e.detail);
  });
  document.addEventListener("apex:mods-changed", function () { refresh(); });

  var playBtn = document.querySelector('[data-action="play"]');
  if (playBtn) playBtn.addEventListener("click", function () { autoInstall(activeProfile()); });

  refresh();
})();
