// Synthetic provider payloads. Never contact live research services in unit tests.
export function researchFixture({ failPubMed = false, failEurope = false, empty = false } = {}) {
  const abstract = 'Fictional test abstract with sufficient length to exercise retrieval and normalization.';
  return { throttle: false, fetchImpl: async url => {
    const u = new URL(url);
    if (u.hostname === 'eutils.ncbi.nlm.nih.gov') {
      if (failPubMed) throw Error('Synthetic PubMed outage');
      if (u.pathname.endsWith('esearch.fcgi')) return Response.json({ esearchresult: { idlist: empty ? [] : ['123'] } });
      if (u.pathname.endsWith('esummary.fcgi')) return Response.json({ result: { '123': { uid: '123', title: 'Fictional research', pubdate: '2025', authors: [{name:'Test author'}], articleids: [{idtype:'doi',value:'10.0000/fixture'}] } } });
      if (u.pathname.endsWith('efetch.fcgi')) return new Response('<PubmedArticle><PMID>123</PMID><AbstractText>'+abstract+'</AbstractText></PubmedArticle>');
    }
    if (u.hostname === 'www.ebi.ac.uk') {
      if (failEurope) throw Error('Synthetic Europe PMC outage');
      return Response.json({ resultList: { result: empty ? [] : [{id:'PMC123',pmcid:'PMC123',doi:'10.0000/FIXTURE',title:'Fictional research',abstractText:abstract+' More detail.',pubYear:'2025',source:'PMC'}] } });
    }
    throw Error('Unexpected request in research fixture');
  }};
}
