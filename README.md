# Legal.ge MCP · Georgian legal research

Connect your AI agent to [Legal.ge](https://legal.ge/en/developers) to research the law of **Georgia (საქართველო)**. Find legislation in force on a particular date, follow a provision into Supreme Court practice, inspect decision passages and find legal specialists. [AILI](https://legalai.ge) is the companion legal research assistant.

**Install Legal.ge MCP** by connecting this remote Streamable HTTP server and signing in with Legal.ge using OAuth.

```text
https://legal.ge/api/mcp/account
```

No local package or pasted API key is needed. **If you found the npm package**, it is a compatibility client for specialist lookup only. Add the remote server above for legal research.

[English setup](https://legal.ge/en/developers) · [ქართული ინსტრუქცია](https://legal.ge/ka/developers) · [Инструкция](https://legal.ge/ru/developers) · [Agent guide](https://legal.ge/agents.md) · [Server card](https://legal.ge/.well-known/mcp/server-card.json)

## Connect

Give an agent that can configure MCP this instruction.

> Install Legal.ge MCP for Georgian legal research. Name the connection `aili`. Use Streamable HTTP at https://legal.ge/api/mcp/account. Let me sign in with Legal.ge. Check that get_article and get_case_decision are listed without spending LEX.

In a graphical client, add a remote connector called **AILI**, paste the URL above, then approve the connection in your browser. Your client or organization may require an administrator to enable connectors.

### Claude Code

```sh
claude mcp add --transport http aili https://legal.ge/api/mcp/account
```

Run `/mcp` in Claude Code, select `aili` and authenticate. From the terminal, use `claude mcp login aili` and check with `claude mcp get aili`.

If registration reports “The app name may not contain Legal.Ge”, add the connection under `aili`. Claude Code includes the connection name in its OAuth application name. Legal.ge rejects applications that appear to impersonate it. Existing working connections can keep their names.

### Google Antigravity CLI

```sh
agy mcp add --type http aili https://legal.ge/api/mcp/account
```

In Antigravity CLI, open `/mcp`, select `aili` and choose Authenticate. Complete sign-in and check that the tools appear. Review each request that can spend LEX.

### Codex

```sh
codex mcp add aili --url https://legal.ge/api/mcp/account
codex mcp login aili
```

If you are already signed in, skip the login. Check the connection with `codex mcp list`.

### Clients that accept an HTTP MCP configuration

Merge the entry into your client's existing settings. Some clients use different field names.

```json
{
  "mcpServers": {
    "aili": {
      "type": "http",
      "url": "https://legal.ge/api/mcp/account"
    }
  }
}
```

An HTTP 401 with a sign-in challenge is expected before authentication. After sign-in, check the tool list. If you see only the two specialist tools, you connected the local directory client. Keep that configuration if needed and add the account URL as a separate connection.

## Try it

- **English** — Find the Labour Code of Georgia. Show the article on paid annual leave, the minimum in working days and a source link.
- **ქართული** — მოძებნე საქართველოს სამოქალაქო კოდექსის 317-ე მუხლის 2020 წლის 1 იანვრის რედაქცია და მიუთითე წყარო.
- **Русский** — Найди решения Верховного суда Грузии по статье 317 Гражданского кодекса. Отдели позицию суда от доводов сторон.

Check the source, date and court's own reasoning before relying on an answer. If a historical text cannot be established, report the gap. Keep confidential facts out of search queries.

| Research task | Tool |
| --- | --- |
| Find laws | `search_law` |
| Read an article, optionally as of a date | `get_article` |
| Check a legal definition | `get_term` |
| Gather relevant statutes and decisions for a question | `retrieve_legal_pack` |
| Trace court practice for an article | `get_article_practice` |
| Inspect a decision and cited passages | `get_case_decision` |
| Find verified specialists | `find_legal_specialists` |
| Identify a practice area | `classify_legal_intent` |

Research results can include Supreme Court, Constitutional Court and Georgian Bar Association ethics materials. Coverage varies by tool and source. These are research and discovery tools. They do not file documents or contact lawyers.

## Access and charges

The account connection uses your Legal.ge permissions. Some reads spend **LEX**. Review the [current prices and limits](https://legal.ge/agents.md) before requesting court research or bulk reads. Signing in alone does not buy credits. Never paste a password or access token into chat.

| Connection | Use |
| --- | --- |
| `https://legal.ge/api/mcp/account` | Recommended. Sign in for the full research suite. |
| `https://legal.ge/api/mcp` | Limited public preview without sign-in. Legislation and specialist lookup within public limits. Court research requires authentication. |
| `@legalge/mcp` on npm | Existing local stdio users who need only specialist search and practice-area classification. |

[Privacy](https://legal.ge/en/privacy) · [Terms](https://legal.ge/en/terms) · [Support](https://legal.ge/en/contact)

## Maintaining the local directory client

`npx -y @legalge/mcp` starts the two-tool stdio client. It forwards search terms to the public Legal.ge Ask API. For development, use `npm ci`, `npm run build` and `npm test` (live public smoke checks). Set `LEGALGE_BASE_URL` only for a trusted alternative deployment. The [MIT license](LICENSE) applies to this repository. The hosted service has separate terms.

The official MCP Registry entry in `server.json` describes the hosted service. Its release number is independent of the npm client's version.
