# Security

Do not put credentials, session cookies, OAuth codes or private account data in public issues. If GitHub private vulnerability reporting is enabled, use the repository's **Security → Report a vulnerability** option. Otherwise open an issue containing only a request for a private reporting channel, without vulnerability details.

Operators should use HTTPS, private bridge networking, unique provider credentials and restricted `.env`/`data/` permissions. Keep Node, dependencies, FFmpeg and yt-dlp current, then run the test suite. Revoke exposed provider credentials at their source and update the server configuration; deleting a committed file alone does not remove a secret from history.

Only the current source version is maintained. This project has no guaranteed security response time.
