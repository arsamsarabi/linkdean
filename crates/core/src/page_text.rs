//! Reader-mode page text extraction for archive search indexing.

use scraper::{ElementRef, Html, Node, Selector};

/// Max Unicode scalar values kept from extracted page text.
pub const PAGE_TEXT_MAX: usize = 100_000;

/// Extract searchable body text from archived HTML. Never panics; may return empty.
pub fn extract_page_text(html: &str) -> String {
    let doc = Html::parse_document(html);
    let Some(root) = select_root(&doc) else {
        return String::new();
    };

    let mut parts = Vec::new();
    collect_text(root, &mut parts);
    let collapsed = join_text_parts(&parts);

    collapsed.chars().take(PAGE_TEXT_MAX).collect()
}

/// Reader-mode Markdown from archived HTML (headings + paragraphs). Never panics; may return empty.
pub fn html_to_reader_markdown(html: &str) -> String {
    let doc = Html::parse_document(html);
    let Some(root) = select_root(&doc) else {
        return String::new();
    };

    let mut blocks = Vec::new();
    collect_markdown_blocks(root, &mut blocks);
    let joined = blocks
        .into_iter()
        .map(|b| b.trim().to_string())
        .filter(|b| !b.is_empty())
        .collect::<Vec<_>>()
        .join("\n\n");

    joined.chars().take(PAGE_TEXT_MAX).collect()
}

fn heading_level(tag: &str) -> Option<u8> {
    match tag {
        "h1" => Some(1),
        "h2" => Some(2),
        "h3" => Some(3),
        "h4" => Some(4),
        "h5" => Some(5),
        "h6" => Some(6),
        _ => None,
    }
}

fn element_text(el: ElementRef<'_>) -> String {
    let mut parts = Vec::new();
    collect_text(el, &mut parts);
    join_text_parts(&parts)
}

fn is_markdown_structure(tag: &str) -> bool {
    heading_level(tag).is_some()
        || matches!(
            tag,
            "p" | "ul"
                | "ol"
                | "li"
                | "blockquote"
                | "pre"
                | "div"
                | "section"
                | "article"
                | "main"
                | "header"
        )
}

fn collect_markdown_blocks(el: ElementRef<'_>, out: &mut Vec<String>) {
    let tag = el.value().name();
    if is_chrome(tag) {
        return;
    }
    if let Some(level) = heading_level(tag) {
        let text = element_text(el);
        if !text.is_empty() {
            out.push(format!("{} {}", "#".repeat(level as usize), text));
        }
        return;
    }
    if tag == "p" || tag == "blockquote" || tag == "pre" {
        let text = element_text(el);
        if !text.is_empty() {
            out.push(text);
        }
        return;
    }
    if tag == "ul" || tag == "ol" {
        let ordered = tag == "ol";
        let mut n = 1u32;
        for child in el.children() {
            if let Node::Element(_) = child.value() {
                if let Some(child_el) = ElementRef::wrap(child) {
                    if child_el.value().name() == "li" {
                        let text = element_text(child_el);
                        if text.is_empty() {
                            continue;
                        }
                        if ordered {
                            out.push(format!("{n}. {text}"));
                            n += 1;
                        } else {
                            out.push(format!("- {text}"));
                        }
                    } else {
                        collect_markdown_blocks(child_el, out);
                    }
                }
            }
        }
        return;
    }
    if tag == "li" {
        // Orphan list item (no ul/ol parent in the walk).
        let text = element_text(el);
        if !text.is_empty() {
            out.push(format!("- {text}"));
        }
        return;
    }

    // Containers: recurse structured children, or emit one paragraph for inline-only trees.
    // Never emit a block per loose text node — that produced blank-line spam with no structure.
    let has_structure = el.children().any(|c| match c.value() {
        Node::Element(e) => is_markdown_structure(e.name()) && !is_chrome(e.name()),
        _ => false,
    });
    if has_structure {
        for child in el.children() {
            if let Node::Element(_) = child.value() {
                if let Some(child_el) = ElementRef::wrap(child) {
                    collect_markdown_blocks(child_el, out);
                }
            }
        }
        return;
    }

    let text = element_text(el);
    if !text.is_empty() {
        out.push(text);
    }
}

fn select_root<'a>(doc: &'a Html) -> Option<ElementRef<'a>> {
    // Selectors are compile-time constants; parse cannot fail for these.
    let article_sel = Selector::parse("article").ok()?;
    let articles: Vec<_> = doc.select(&article_sel).collect();
    if articles.len() == 1 {
        return Some(articles[0]);
    }

    let main_sel = Selector::parse("main").ok()?;
    if let Some(main) = doc.select(&main_sel).next() {
        return Some(main);
    }

    let body_sel = Selector::parse("body").ok()?;
    doc.select(&body_sel).next()
}

fn is_chrome(tag: &str) -> bool {
    matches!(tag, "script" | "style" | "nav" | "footer" | "aside")
}

/// Block-ish tags that create a word boundary even when adjacent text nodes have none.
fn is_blockish(tag: &str) -> bool {
    matches!(
        tag,
        "p" | "div"
            | "br"
            | "hr"
            | "li"
            | "tr"
            | "td"
            | "th"
            | "blockquote"
            | "pre"
            | "section"
            | "article"
            | "header"
            | "main"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "ul"
            | "ol"
            | "table"
            | "thead"
            | "tbody"
            | "tfoot"
    )
}

/// Collapse collected text pieces into a single whitespace-normalized string.
/// Adjacent pieces are concatenated (no forced space) so inline tags do not split
/// words; source whitespace and block boundaries supply separators.
fn join_text_parts(parts: &[String]) -> String {
    parts
        .concat()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn collect_text(el: ElementRef<'_>, out: &mut Vec<String>) {
    for child in el.children() {
        match child.value() {
            Node::Text(t) => {
                // Keep source whitespace so adjacent inline pieces only separate
                // when the HTML actually had whitespace between them.
                if !t.is_empty() {
                    out.push(t.to_string());
                }
            }
            Node::Element(e) => {
                let tag = e.name();
                if is_chrome(tag) {
                    continue;
                }
                if tag == "br" || tag == "hr" {
                    out.push(" ".to_string());
                    continue;
                }
                if let Some(child_el) = ElementRef::wrap(child) {
                    if is_blockish(tag) {
                        out.push(" ".to_string());
                    }
                    collect_text(child_el, out);
                    if is_blockish(tag) {
                        out.push(" ".to_string());
                    }
                }
            }
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inline_tags_do_not_split_words() {
        let html = r#"<html><body><article><p>Hel<i>lo</i> world</p></article></body></html>"#;
        let text = extract_page_text(html);
        assert!(text.contains("Hello"), "got {text:?}");
        assert!(!text.contains("Hel lo"), "got {text:?}");
        assert!(text.contains("Hello world"), "got {text:?}");

        let md = html_to_reader_markdown(html);
        assert!(md.contains("Hello"), "got {md:?}");
        assert!(!md.contains("Hel lo"), "got {md:?}");
    }

    #[test]
    fn article_body_is_kept_and_chrome_is_dropped() {
        let html = r#"<html><body>
      <nav>Home About</nav>
      <article><h1>UniquePhrase</h1><p>Body words here.</p></article>
      <footer>Copyright</footer>
      <script>ignore()</script>
    </body></html>"#;
        let text = extract_page_text(html);
        assert!(text.contains("UniquePhrase"));
        assert!(text.contains("Body words"));
        assert!(!text.contains("ignore()"));
        assert!(!text.contains("Home About"));
        assert!(!text.contains("Copyright"));
    }

    #[test]
    fn empty_or_garbage_yields_empty_or_short() {
        assert!(extract_page_text("").len() < 8);
        assert!(extract_page_text("<html><body></body></html>").len() < 32);
    }

    #[test]
    fn output_is_capped_at_page_text_max_ascii() {
        let para = "word ".repeat(PAGE_TEXT_MAX / 4);
        let html = format!("<html><body><article>{para}</article></body></html>");
        assert!(extract_page_text(&html).chars().count() <= PAGE_TEXT_MAX);
    }

    #[test]
    fn output_is_capped_at_page_text_max_multibyte() {
        let para = "é".repeat(PAGE_TEXT_MAX + 10);
        let html = format!("<html><body><article>{para}</article></body></html>");
        let text = extract_page_text(&html);
        assert!(text.chars().count() <= PAGE_TEXT_MAX);
        assert!(!text.is_empty());
    }

    #[test]
    fn multiple_articles_prefer_main_then_body() {
        let html = r#"<html><body>
          <main>
            <article>FirstPiece</article>
            <article>SecondPiece</article>
          </main>
        </body></html>"#;
        let text = extract_page_text(html);
        assert!(text.contains("FirstPiece"));
        assert!(text.contains("SecondPiece"));

        let body_only = r#"<html><body>
          <article>A</article>
          <article>B</article>
          <p>BodyFallback</p>
        </body></html>"#;
        let text = extract_page_text(body_only);
        assert!(text.contains("A") && text.contains("B") && text.contains("BodyFallback"));
    }

    #[test]
    fn headings_and_paragraphs_become_markdown() {
        let html = r#"<html><body>
      <article><h1>Title</h1><p>First para.</p><h2>Sub</h2><p>Second.</p></article>
    </body></html>"#;
        let md = html_to_reader_markdown(html);
        assert!(md.contains("# Title"));
        assert!(md.contains("## Sub"));
        assert!(md.contains("First para."));
        assert!(md.contains("Second."));
    }

    #[test]
    fn lists_become_markdown_markers() {
        let html = r#"<html><body><article>
          <ul><li>Alpha</li><li>Beta</li></ul>
          <ol><li>One</li><li>Two</li></ol>
        </article></body></html>"#;
        let md = html_to_reader_markdown(html);
        assert!(md.contains("- Alpha"), "got {md:?}");
        assert!(md.contains("- Beta"), "got {md:?}");
        assert!(md.contains("1. One"), "got {md:?}");
        assert!(md.contains("2. Two"), "got {md:?}");
    }

    #[test]
    fn inline_markup_under_div_is_one_paragraph_not_line_spam() {
        let html = r#"<html><body><article>
          <div>Hello <b>world</b>!</div>
        </article></body></html>"#;
        let md = html_to_reader_markdown(html);
        assert_eq!(md, "Hello world!");
        assert!(!md.contains("\n\n"), "got {md:?}");
    }

    #[test]
    fn chrome_is_dropped_from_markdown() {
        let html = r#"<html><body>
      <nav>Nav noise</nav>
      <article><h1>Keep</h1><p>Body</p></article>
      <footer>Footer noise</footer>
      <script>ignore()</script>
    </body></html>"#;
        let md = html_to_reader_markdown(html);
        assert!(md.contains("# Keep"));
        assert!(md.contains("Body"));
        assert!(!md.contains("Nav noise"));
        assert!(!md.contains("Footer noise"));
        assert!(!md.contains("ignore"));
    }

    #[test]
    fn markdown_output_is_capped_at_page_text_max_multibyte() {
        let unit = "字";
        let many = unit.repeat(PAGE_TEXT_MAX + 50);
        let html = format!("<article><p>{many}</p></article>");
        let md = html_to_reader_markdown(&html);
        assert!(md.chars().count() <= PAGE_TEXT_MAX);
    }

    #[test]
    fn markdown_empty_or_garbage_yields_empty() {
        assert!(html_to_reader_markdown("").is_empty());
        assert!(
            html_to_reader_markdown("<html><body><nav>x</nav></body></html>").is_empty()
                || html_to_reader_markdown("<html><body></body></html>").is_empty()
        );
    }
}
