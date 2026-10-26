<%@ page contentType="text/html;charset=UTF-8" language="java" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
<!DOCTYPE html>
<html>
<head>
    <title>Books - Spring Lab</title>
    <style>
        body { font-family: system-ui, sans-serif; margin: 2rem; }
        table { border-collapse: collapse; }
        th, td { border: 1px solid #ccc; padding: .4rem .8rem; text-align: left; }
        tr.hl { background: #fff3bf; }
    </style>
</head>
<body>
<h1>Books (${books.size()})</h1>

<%-- JSTL loop; EL reads JavaBean getters: ${book.title} -> getTitle() --%>
<table>
    <thead><tr><th>#</th><th>Title</th><th>Author</th><th>Year</th><th>Price</th></tr></thead>
    <tbody>
    <c:forEach var="book" items="${books}" varStatus="st">
        <tr class="${book.author == highlight ? 'hl' : ''}">
            <td>${st.count}</td>
            <td><c:out value="${book.title}"/></td>
            <td><a href="?highlight=${book.author}"><c:out value="${book.author}"/></a></td>
            <td>${book.publishedYear}</td>
            <td><fmt:formatNumber value="${book.price}" type="currency" currencySymbol="$"/></td>
        </tr>
    </c:forEach>
    <c:if test="${empty books}">
        <tr><td colspan="5">No books yet.</td></tr>
    </c:if>
    </tbody>
</table>

<p>JSON version: <a href="/api/books">/api/books</a> - <a href="/h2-console">H2 console</a></p>
</body>
</html>
