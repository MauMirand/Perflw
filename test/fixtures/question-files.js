'use strict';
/* Files as a student has them, for the question maker (ADR-021): slides with half sentences and headings, and a page of history. Written
   for Perflw, none of the owner's files. Shaped like a file analysis. */
module.exports = [
  {
    id: 'statements', title: 'Financial statements', keywords: ['assets', 'liabilities', 'equity', 'income statement', 'balance sheet', 'cash flow'],
    sections: [
      { number: '1', title: 'Financial statements', page: 3, description: 'are reports that summarize the financial performance and position of a company.',
        keyPoints: ['Financial statements help investors decide whether to buy shares.', 'Managers use them to compare one year with another.', 'The accounting period is usually one year.'] },
      { number: '2', title: 'Income statement', page: 5, description: 'The income statement shows the revenue and expenses of a company during a period.',
        keyPoints: ['Net income is what remains after expenses are subtracted from revenue.', 'When expenses are higher than revenue, the company reports a net loss.', 'Revenue is the money a company earns from selling goods or services.', 'Expenses include rent, salaries and electricity.'] },
      { number: '3', title: 'Balance sheet', page: 7, description: 'The balance sheet lists what a company owns and owes on one date.',
        keyPoints: ['Assets are resources that a company controls.', 'Liabilities are amounts that a company owes to others.', 'Equity is the part of the assets that belongs to the owners.', 'Current assets such as cash, inventory and receivables turn into cash within one year.', 'The balance sheet always balances because every asset is paid for with debt or equity.'] },
      { number: '4', title: 'STATEMENT OF CHANGES IN EQUITY', page: 9, description: 'STATEMENT OF CHANGES IN EQUITY The statement shows how equity moved from the start to the end of a period.',
        keyPoints: ['Owner investments increase equity.', 'Dividends decrease equity because cash leaves the company.', 'A net loss lowers retained earnings.'] },
      { number: '5', title: 'Statement of cash flows', page: 11, description: 'The statement of cash flows explains why cash went up or down during a period.',
        keyPoints: ['Operating activities are the daily work that earns revenue.', 'Investing activities are purchases and sales of long-term assets.', 'Financing activities are loans, repayments and dividends.', 'Buying a delivery truck is an example of an investing activity.', 'Taking a bank loan is an example of a financing activity.'] },
    ],
  },
  {
    id: 'stakeholders', title: 'Stakeholders', keywords: ['stakeholders', 'customers', 'suppliers', 'community'],
    sections: [
      { number: '1', title: 'What a stakeholder is', page: 2, description: 'A stakeholder is a person or group with an interest in what a business does.',
        keyPoints: ['A shareholder is a person who owns part of a company.', 'Every shareholder is a stakeholder, but not every stakeholder owns shares.'] },
      { number: '2', title: 'Internal stakeholders', page: 3, description: 'Internal stakeholders are people inside the business.',
        keyPoints: ['Internal stakeholders include employees, managers and owners.', 'Employees want fair pay and safe work.', 'Managers want the business to grow.', 'If the business closes, employees lose their income.'] },
      { number: '3', title: 'External stakeholders', page: 4, description: 'External stakeholders are people outside the business who are affected by it.',
        keyPoints: ['External stakeholders include customers, suppliers and the local community.', 'Suppliers want to be paid on time.', 'When a factory pollutes a river, the local community suffers.', 'Customers want good products at a fair price.'] },
      { number: '4', title: 'Conflicts', page: 5, description: 'Stakeholders often want different things, so a business has to balance their interests.',
        keyPoints: ['Higher wages please employees but reduce the profit of the owners.', 'Lower prices attract customers because they can save money.', 'Moving a factory abroad lowers costs.'] },
    ],
  },
  {
    id: 'revolution', title: 'The Philippine Revolution', keywords: ['Katipunan', 'Bonifacio', 'Aguinaldo', 'Spain', 'Kawit'],
    sections: [
      { number: '1', title: 'Causes', page: 1, description: 'Many Filipinos turned against Spain because the friars held too much land and power.',
        keyPoints: ['The execution of three priests in 1872 angered educated Filipinos.', 'José Rizal wrote two novels that showed the abuses of the friars.', 'Rizal wanted peaceful reforms, not a war.'] },
      { number: '2', title: 'The Katipunan', page: 2, description: 'The Katipunan was a secret society that wanted independence from Spain.',
        keyPoints: ['Andrés Bonifacio founded the Katipunan in Manila in 1892.', 'When the Spanish discovered the Katipunan in August 1896, the fighting began.', 'Members signed their names with their own blood.'] },
      { number: '3', title: 'War and exile', page: 3, description: 'Rizal was shot in Manila on 30 December 1896.',
        keyPoints: ['The death of Rizal united Filipinos against Spain.', 'Emilio Aguinaldo replaced Bonifacio as leader in 1897.', 'The Pact of Biak-na-Bato sent Aguinaldo into exile in Hong Kong.'] },
      { number: '4', title: 'Independence', page: 4, description: 'Aguinaldo declared independence in Kawit on 12 June 1898.',
        keyPoints: ['Spain sold the Philippines to the United States for 20 million dollars.', 'After the Treaty of Paris was signed, the Philippines passed from Spain to the United States.', 'The Malolos Constitution created the first republic in Asia.'] },
    ],
  },
];
