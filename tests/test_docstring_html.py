"""The HTML of docstring_html.rst_to_html has the structure that the clients
(src/lib/utils/docstringHtml.ts, KaTeX in rstRenderer.ts) rely on."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "scripts"))
from docstring_html import rst_to_html  # noqa: E402

DOCSTRING = """Pumped volume with :math:`N` species.

    .. math::

        V \\frac{dp}{dt} = Q_{in} - S p

    Parameters
    ----------
    volume : float
        Gas volume [m3].

    Inputs
    ------
    n_in
        Inflow [mol/s].
    """


def test_sections_and_definition_lists():
    html = rst_to_html(DOCSTRING)
    assert '<div class="section" id="parameters">\n<h4>Parameters</h4>\n<dl class="docutils">' in html
    assert '<div class="section" id="inputs">\n<h4>Inputs</h4>\n<dl class="docutils">' in html
    assert '<dt>volume <span class="classifier-delimiter">:</span> <span class="classifier">float</span></dt>' in html
    assert "<dt>n_in</dt>" in html


def test_math_is_left_to_katex():
    html = rst_to_html(DOCSTRING)
    assert '<span class="math">\\(N\\)</span>' in html
    assert '<div class="math">' in html


def test_empty_docstring():
    assert rst_to_html("") == ""
    assert rst_to_html(None) == ""
