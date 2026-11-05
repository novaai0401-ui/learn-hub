---
title: "File uploads: @MultipartConfig and Part"
description: How multipart/form-data reaches a servlet, how the Part API and size limits work, and how to store uploads safely.
minutes: 14
objectives:
  - Configure @MultipartConfig and explain maxFileSize, maxRequestSize and fileSizeThreshold
  - Read files and fields with getParts/getPart and Part.getSubmittedFileName
  - Validate uploads defensively (size, type, filename, storage location)
---

## Explain it like I'm 10

When you upload a photo with a form, the browser cannot send it as a simple "name = value". It packs the form into several parts, each with its own label, separated by a special divider line. The server must unpack those parts, check their size and type, and store the file safely.

Think of a lunchbox with dividers. One section holds a sandwich labelled "title", another holds an apple labelled "photo". The lunch lady opens each section, reads its label, and checks nobody packed a watermelon that will not fit.

Tiny example: a form sends title = "My cat" and photo = cat.png (200 KB). The server sees two parts. If the size limit is 1 MB, 200 KB is fine; a 5 MB file is refused. It saves the picture under a new safe name it made up, not "../../secret.png" as typed by the user.

Words to know:
- **multipart/form-data**: the form format that splits data into parts so files can be sent.
- **Boundary**: the divider text that separates one part from the next.
- **Part**: one piece of the upload, with its own name, headers and content.
- **@MultipartConfig**: a label on a servlet that switches on upload handling and sets size limits.
- **Path traversal**: a trick using names like "../" to write files where they should not go.


## The wire format

A file upload is a POST with `enctype="multipart/form-data"`. The body is split by a boundary into
**parts**, each with its own headers:

```text
POST /upload HTTP/1.1
Content-Type: multipart/form-data; boundary=XyZ

--XyZ
Content-Disposition: form-data; name="title"

Quarterly report
--XyZ
Content-Disposition: form-data; name="file"; filename="q3.pdf"
Content-Type: application/pdf

%PDF-1.7 ...binary...
--XyZ--
```

Without `@MultipartConfig` (or `<multipart-config>` in `web.xml`) the container does not parse
this, so `getParameter("title")` returns `null`. That is the classic "my form fields vanished" bug.

```java
@WebServlet("/upload")
@MultipartConfig(
    fileSizeThreshold = 1024 * 1024,      // above 1 MB, buffer the part to a temp file instead of memory
    maxFileSize       = 10 * 1024 * 1024, // per part; exceeding it -> IllegalStateException
    maxRequestSize    = 20 * 1024 * 1024, // whole body
    location          = "/var/app/tmp")   // temp dir for the buffered parts
public class UploadServlet extends HttpServlet {
    private static final Set<String> ALLOWED = Set.of("application/pdf", "image/png");

    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException, ServletException {
        String title = req.getParameter("title");          // works once multipart parsing is on
        Part file = req.getPart("file");
        if (!ALLOWED.contains(file.getContentType())) { resp.sendError(415); return; }
        String original = Paths.get(file.getSubmittedFileName()).getFileName().toString(); // strip any path
        String stored = UUID.randomUUID() + ext(original);  // never trust the client's name for storage
        try (InputStream in = file.getInputStream()) {
            Files.copy(in, uploadDir.resolve(stored));
        }
        file.delete();                                       // remove the temp file early
        resp.sendRedirect("files/" + stored);               // POST-redirect-GET
    }
}
```

In Spring Boot the same limits are `spring.servlet.multipart.max-file-size` and
`max-request-size`, and the controller receives a `MultipartFile`. Before Servlet 3.0 people used
Apache Commons FileUpload.

**Security checklist:** cap sizes (denial of service), check type by content as well as the header
(the `Content-Type` is client-supplied), strip directory parts from `getSubmittedFileName()` (path
traversal like `../../etc/passwd`), store outside the web root under a generated name, and scan if
users download each other's files.

## Modelling the part parser

```java run
import java.util.*;

record Part(String name, String filename, String contentType, byte[] data) {
    long size() { return data.length; }
}

public class MultipartDemo {
    static List<Part> parse(String body, String boundary) {
        List<Part> parts = new ArrayList<>();
        for (String chunk : body.split("--" + boundary)) {
            chunk = chunk.strip();
            if (chunk.isEmpty() || chunk.equals("--")) continue;
            String[] headAndBody = chunk.split("\n\n", 2);
            String name = null, filename = null, type = "text/plain";
            for (String h : headAndBody[0].split("\n")) {
                if (h.startsWith("Content-Disposition")) {
                    for (String kv : h.split(";")) {
                        kv = kv.strip();
                        if (kv.startsWith("name=")) name = kv.substring(6, kv.length() - 1);
                        if (kv.startsWith("filename=")) filename = kv.substring(10, kv.length() - 1);
                    }
                } else if (h.startsWith("Content-Type:")) type = h.substring(13).strip();
            }
            parts.add(new Part(name, filename, type, headAndBody[1].getBytes()));
        }
        return parts;
    }

    public static void main(String[] args) {
        String body = """
            --B
            Content-Disposition: form-data; name="title"

            Q3 report
            --B
            Content-Disposition: form-data; name="file"; filename="q3.pdf"
            Content-Type: application/pdf

            %PDF-1.7 fake
            --B--
            """;
        for (Part p : parse(body, "B"))
            System.out.println(p.name() + " file=" + p.filename() + " type=" + p.contentType() + " size=" + p.size());
    }
}
```

A part with no `filename` is an ordinary form field; that is how the container turns it into a
request parameter.

## Exercise: validate uploaded parts

Implement `validate` so that each file part gets one verdict, checked in this order:
size over `MAX` gives `413 too large`, a content type not in `ALLOWED` gives `415 unsupported`,
otherwise `stored as <safe name>`, where the safe name is the submitted name with everything up to
the last `/` or `\` removed.

```java exercise id=upload-validate
import java.util.*;

record Part(String filename, String contentType, long size) {}

public class Main {
    static final long MAX = 1000;
    static final Set<String> ALLOWED = Set.of("application/pdf", "image/png");

    static String validate(Part p) {
        // TODO
        return "";
    }

    public static void main(String[] args) {
        List<Part> parts = List.of(
            new Part("cv.pdf", "application/pdf", 800),
            new Part("movie.png", "image/png", 5000),
            new Part("run.sh", "text/x-sh", 10),
            new Part("../../etc/logo.png", "image/png", 20),
            new Part("C:\\Users\\a\\scan.pdf", "application/pdf", 30));
        for (Part p : parts) System.out.println(p.filename() + " -> " + validate(p));
    }
}
```

```text expect id=upload-validate
cv.pdf -> stored as cv.pdf
movie.png -> 413 too large
run.sh -> 415 unsupported
../../etc/logo.png -> stored as logo.png
C:\Users\a\scan.pdf -> stored as scan.pdf
```

```java solution id=upload-validate
import java.util.*;

record Part(String filename, String contentType, long size) {}

public class Main {
    static final long MAX = 1000;
    static final Set<String> ALLOWED = Set.of("application/pdf", "image/png");

    static String validate(Part p) {
        if (p.size() > MAX) return "413 too large";
        if (!ALLOWED.contains(p.contentType())) return "415 unsupported";
        String n = p.filename();
        int cut = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        return "stored as " + n.substring(cut + 1);
    }

    public static void main(String[] args) {
        List<Part> parts = List.of(
            new Part("cv.pdf", "application/pdf", 800),
            new Part("movie.png", "image/png", 5000),
            new Part("run.sh", "text/x-sh", 10),
            new Part("../../etc/logo.png", "image/png", 20),
            new Part("C:\\Users\\a\\scan.pdf", "application/pdf", 30));
        for (Part p : parts) System.out.println(p.filename() + " -> " + validate(p));
    }
}
```

## Interview check

- **How do you handle file uploads in a servlet?**
  > Annotate the servlet with `@MultipartConfig` (or `<multipart-config>`), post with `multipart/form-data`, then use `req.getPart(name)` or `getParts()`. Read `Part.getInputStream()`, take the client name from `getSubmittedFileName()`, and write to storage. Spring wraps this as `MultipartFile`.
- **What do `maxFileSize`, `maxRequestSize` and `fileSizeThreshold` control?**
  > The per-part cap, the whole-body cap (both rejected with `IllegalStateException`, usually mapped to 413), and the size above which a part is buffered to a temp file in `location` rather than memory.
- **Why are form fields `null` in an upload form?**
  > Multipart bodies are only parsed when multipart config is enabled. Without it the container sees no URL-encoded parameters.
- **What are the security risks?**
  > Huge uploads (DoS), spoofed content type, path traversal via the filename, executable files in the web root, and stored malware. Cap sizes, sniff content, sanitise or replace names, store outside the docroot.
- **How would you handle a 2 GB upload?**
  > Do not buffer it in memory: stream `getInputStream()` straight to disk or object storage, or better, have the client upload directly to S3 with a pre-signed URL so the app server never carries the bytes.
