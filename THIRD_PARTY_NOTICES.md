# Third-party notices

The MIT license in this repository covers this project's original source, not third-party dependencies, music, images, branding or service data.

- discord.js and @discordjs/voice: MIT. See the packages installed from the pinned package-lock.json and https://github.com/discordjs/discord.js.
- opusscript: MIT wrapper; its bundled codec components retain their upstream notices. See the installed package's LICENSE and https://github.com/abalabahaha/opusscript.
- Node.js: includes components under their own licenses; https://github.com/nodejs/node/blob/main/LICENSE.
- yt-dlp: core source is Unlicense; bundled components and distributions may have additional terms. See https://github.com/yt-dlp/yt-dlp#license and the installed Python packages' notices.
- FFmpeg: licensing depends on the distribution build and enabled components. The Docker image uses the Debian package. See https://ffmpeg.org/legal.html and the installed package's copyright files.
- Debian, Python and other runtime packages retain their respective licenses. The repository does not vendor their source or replace their notices.

Keep upstream license and copyright notices when redistributing dependency code or container images. Music providers and their artwork remain subject to their own terms and rights.
