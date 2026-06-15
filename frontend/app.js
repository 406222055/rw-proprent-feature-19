const moneyFormatter = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
  maximumFractionDigits: 0
});

const state = {
  props: [],
  rentals: [],
  summary: {}
};

const damageLabels = {
  none: '无损',
  minor: '轻微磨损',
  moderate: '中度损坏',
  severe: '严重损坏',
  lost: '丢失'
};

const api = {
  async get(path) {
    const response = await fetch(path);
    return parseResponse(response);
  },
  async post(path, payload) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return parseResponse(response);
  },
  async addExtraFee(rentalId, extraFees) {
    const response = await fetch(`/api/rentals/${rentalId}/extra-fees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extraFees })
    });
    return parseResponse(response);
  }
};

async function parseResponse(response) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || '请求失败');
  }
  return data;
}

function money(value) {
  return moneyFormatter.format(Number(value || 0));
}

function toast(message) {
  const target = document.querySelector('#toast');
  target.textContent = message;
  target.classList.add('show');
  window.clearTimeout(toast.timer);
  toast.timer = window.setTimeout(() => target.classList.remove('show'), 2400);
}

function createExtraFeeRow(index = 0, readonly = false, name = '', amount = '') {
  const row = document.createElement('div');
  row.className = 'extra-fee-row';
  row.dataset.index = index;
  row.innerHTML = `
    <input type="text" class="fee-name" placeholder="费用名称（如：运输费）" value="${name}" ${readonly ? 'readonly' : ''} />
    <input type="number" class="fee-amount" placeholder="金额" min="0" value="${amount}" ${readonly ? 'readonly' : ''} />
    ${!readonly ? '<button type="button" class="danger-action remove-fee-btn">删除</button>' : ''}
  `;
  return row;
}

function renderExtraFeesList() {
  const list = document.querySelector('#extraFeesList');
  list.innerHTML = '';
  const rows = list.querySelectorAll('.extra-fee-row');
  if (rows.length === 0) {
    const row = createExtraFeeRow(0);
    list.appendChild(row);
  }
  updateExtraFeesTotal();
}

function addExtraFeeRow() {
  const list = document.querySelector('#extraFeesList');
  const currentRows = list.querySelectorAll('.extra-fee-row');
  const newIndex = currentRows.length;
  const row = createExtraFeeRow(newIndex);
  list.appendChild(row);
  bindExtraFeeRowEvents(row);
  updateExtraFeesTotal();
}

function removeExtraFeeRow(event) {
  const row = event.currentTarget.closest('.extra-fee-row');
  row.remove();
  updateExtraFeesTotal();
}

function updateExtraFeesTotal() {
  const list = document.querySelector('#extraFeesList');
  const amountInputs = list.querySelectorAll('.fee-amount');
  let total = 0;
  amountInputs.forEach((input) => {
    const value = Number(input.value) || 0;
    total += value;
  });
  document.querySelector('#extraFeesTotalDisplay').textContent = money(total);
}

function collectExtraFees() {
  const list = document.querySelector('#extraFeesList');
  const rows = list.querySelectorAll('.extra-fee-row');
  const fees = [];
  rows.forEach((row) => {
    const name = row.querySelector('.fee-name').value.trim();
    const amount = Number(row.querySelector('.fee-amount').value) || 0;
    if (name && amount > 0) {
      fees.push({ name, amount });
    }
  });
  return fees;
}

function bindExtraFeeRowEvents(row) {
  const removeBtn = row.querySelector('.remove-fee-btn');
  if (removeBtn) {
    removeBtn.addEventListener('click', removeExtraFeeRow);
  }
  const amountInput = row.querySelector('.fee-amount');
  if (amountInput) {
    amountInput.addEventListener('input', updateExtraFeesTotal);
  }
}

function bindExtraFeesEvents() {
  document.querySelector('#addExtraFeeBtn').addEventListener('click', addExtraFeeRow);
  const list = document.querySelector('#extraFeesList');
  list.addEventListener('click', (event) => {
    if (event.target.classList.contains('remove-fee-btn')) {
      removeExtraFeeRow(event);
    }
  });
  list.addEventListener('input', (event) => {
    if (event.target.classList.contains('fee-amount')) {
      updateExtraFeesTotal();
    }
  });
}

async function loadData() {
  const [summary, props, rentals] = await Promise.all([
    api.get('/api/summary'),
    api.get('/api/props'),
    api.get('/api/rentals')
  ]);
  state.summary = summary;
  state.props = props;
  state.rentals = rentals;
  renderAll();
}

function renderAll() {
  renderSummary();
  renderActiveRentals();
  renderStockAlerts();
  renderProps();
  renderRentalPicker();
  renderExtraFeesList();
  renderRentals();
  renderReturns();
}

function renderSummary() {
  const cards = [
    ['道具种类', state.summary.propCount],
    ['可租库存', state.summary.availableUnits],
    ['租借中订单', state.summary.activeRentalCount],
    ['待收赔付', money(state.summary.compensationReceivable)]
  ];
  document.querySelector('#summaryCards').innerHTML = cards
    .map(([label, value]) => `<article class="metric"><span>${label}</span><strong>${value}</strong></article>`)
    .join('');
}

function renderActiveRentals() {
  const active = state.rentals.filter((rental) => rental.status === 'rented');
  document.querySelector('#activeRentalRows').innerHTML = active.length
    ? active
        .map(
          (rental) => `
          <tr>
            <td>${rental.orderNo}</td>
            <td>${rental.crewName}</td>
            <td>${rental.sceneName}</td>
            <td>${money(rental.rentTotal)}</td>
            <td>${money(rental.depositTotal)}</td>
          </tr>`
        )
        .join('')
    : '<tr><td colspan="5" class="empty">暂无待归还订单</td></tr>';
}

function renderStockAlerts() {
  const alerts = state.props.filter((prop) => prop.stockAvailable <= Math.max(1, Math.floor(prop.stockTotal * 0.25)));
  document.querySelector('#stockAlerts').innerHTML = alerts.length
    ? alerts
        .map(
          (prop) => `
          <article class="alert-item">
            <strong>${prop.name}</strong>
            <div class="meta">可租 ${prop.stockAvailable} / 总库存 ${prop.stockTotal}，编号 ${prop.code}</div>
          </article>`
        )
        .join('')
    : '<div class="empty">库存状态正常</div>';
}

function renderProps() {
  document.querySelector('#propCards').innerHTML = state.props
    .map(
      (prop) => `
      <article class="prop-card">
        <header>
          <div>
            <strong>${prop.name}</strong>
            <div class="meta">${prop.code} · ${prop.category}</div>
          </div>
          <span class="tag ${prop.stockAvailable === 0 ? 'danger' : ''}">可租 ${prop.stockAvailable}/${prop.stockTotal}</span>
        </header>
        <div class="line-list">
          <span>日租金 <span class="money">${money(prop.dailyRate)}</span>，押金 <span class="money">${money(prop.deposit)}</span></span>
          <span>替换价 ${money(prop.replacementValue)}</span>
          <span>${prop.conditionNote || '暂无成色备注'}</span>
        </div>
      </article>`
    )
    .join('');
}

function renderRentalPicker() {
  const availableProps = state.props.filter((prop) => prop.stockAvailable > 0);
  document.querySelector('#rentalPropPicker').innerHTML = availableProps.length
    ? availableProps
        .map(
          (prop) => `
        <label class="picker-item">
          <span>
            <strong>${prop.name}</strong>
            <span class="meta">${prop.code} · ${money(prop.dailyRate)}/天 · 可租 ${prop.stockAvailable}</span>
          </span>
          <input type="number" min="0" max="${prop.stockAvailable}" value="0" data-prop-id="${prop.id}" />
        </label>`
        )
        .join('')
    : '<div class="empty">暂无可租道具</div>';
}

function renderRentals() {
  const container = document.querySelector('#rentalCards');
  container.innerHTML = state.rentals.length
    ? state.rentals
        .map(
          (rental) => `
      <article class="rental-card" data-rental-id="${rental.id}">
        <header>
          <div>
            <strong>${rental.orderNo}</strong>
            <div class="meta">${rental.crewName} · ${rental.sceneName}</div>
          </div>
          <span class="tag ${rental.status === 'returned' ? '' : 'warn'}">${rental.status === 'returned' ? '已归还' : '租借中'}</span>
        </header>
        <div class="line-list">
          <span>${rental.startDate} 至 ${rental.endDate}</span>
          <span>${rental.items.map((item) => `${item.propName} x${item.quantity}`).join('，')}</span>
          <span>租金 <span class="money">${money(rental.rentTotal)}</span>，附加费 <span class="money">${money(rental.extraFeesTotal || 0)}</span>，合计 <span class="money">${money(rental.grandTotal || rental.rentTotal)}</span></span>
          <span>押金 <span class="money">${money(rental.depositTotal)}</span>，赔付 <span class="money">${money(rental.compensationTotal)}</span></span>
        </div>
        <div class="card-actions">
          <button type="button" class="secondary-action view-detail-btn">查看详情</button>
        </div>
      </article>`
        )
        .join('')
    : '<div class="empty">暂无租赁单</div>';

  container.querySelectorAll('.rental-card').forEach((card) => {
    card.querySelector('.view-detail-btn').addEventListener('click', () => {
      const rentalId = card.dataset.rentalId;
      showRentalDetail(rentalId);
    });
  });
}

function renderReturns() {
  const active = state.rentals.filter((rental) => rental.status === 'rented');
  document.querySelector('#returnCards').innerHTML = active.length
    ? active
        .map(
          (rental) => `
      <form class="return-card" data-rental-id="${rental.id}">
        <header>
          <div>
            <strong>${rental.orderNo}</strong>
            <div class="meta">${rental.crewName} · 押金 ${money(rental.depositTotal)}</div>
          </div>
          <span class="tag warn">待验损</span>
        </header>
        ${rental.items
          .map(
            (item) => `
          <div class="return-item" data-item-id="${item.id}">
            <div>
              <strong>${item.propName} x${item.quantity}</strong>
              <div class="meta">单项押金 ${money(item.depositAmount)}</div>
            </div>
            <label>损耗程度
              <select name="damageLevel">
                ${Object.entries(damageLabels)
                  .map(([value, label]) => `<option value="${value}">${label}</option>`)
                  .join('')}
              </select>
            </label>
            <label>归还备注<input name="returnCondition" placeholder="划痕、缺件或已清点" /></label>
          </div>`
          )
          .join('')}
        <div class="actions">
          <label>已收赔付款<input name="paidTotal" type="number" min="0" value="0" /></label>
          <button type="submit" class="primary-action">确认归还</button>
        </div>
      </form>`
        )
        .join('')
    : '<div class="empty">当前没有待归还订单</div>';

  document.querySelectorAll('.return-card').forEach((form) => {
    form.addEventListener('submit', handleReturnSubmit);
  });
}

function bindNavigation() {
  document.querySelectorAll('.nav-item').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach((item) => item.classList.remove('active'));
      document.querySelectorAll('.view').forEach((view) => view.classList.remove('active'));
      button.classList.add('active');
      document.querySelector(`#${button.dataset.view}`).classList.add('active');
    });
  });
}

function formDataToObject(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function handlePropSubmit(event) {
  event.preventDefault();
  const payload = formDataToObject(event.currentTarget);
  await api.post('/api/props', payload);
  event.currentTarget.reset();
  toast('道具已入库');
  await loadData();
}

async function handleRentalSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = formDataToObject(form);
  payload.items = [...document.querySelectorAll('#rentalPropPicker input')]
    .map((input) => ({ propId: input.dataset.propId, quantity: Number(input.value) }))
    .filter((item) => item.quantity > 0);
  payload.extraFees = collectExtraFees();

  await api.post('/api/rentals', payload);
  form.reset();
  document.querySelector('#extraFeesList').innerHTML = '';
  renderExtraFeesList();
  toast('租赁单已生成，库存已占用');
  await loadData();
}

async function handleReturnSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = {
    paidTotal: Number(new FormData(form).get('paidTotal') || 0),
    items: [...form.querySelectorAll('.return-item')].map((row) => ({
      itemId: row.dataset.itemId,
      damageLevel: row.querySelector('[name="damageLevel"]').value,
      returnCondition: row.querySelector('[name="returnCondition"]').value
    }))
  };

  await api.post(`/api/rentals/${form.dataset.rentalId}/return`, payload);
  toast('归还已确认，赔付金额已计算');
  await loadData();
}

function showRentalDetail(rentalId) {
  const rental = state.rentals.find((r) => r.id === rentalId);
  if (!rental) return;

  const isReturned = rental.status === 'returned';
  const extraFees = rental.extraFees || [];

  const detailHtml = `
    <div class="detail-section">
      <h2>订单信息</h2>
      <div class="detail-grid">
        <div><span class="detail-label">订单号：</span><strong>${rental.orderNo}</strong></div>
        <div><span class="detail-label">状态：</span><span class="tag ${isReturned ? '' : 'warn'}">${isReturned ? '已归还' : '租借中'}</span></div>
        <div><span class="detail-label">剧组：</span>${rental.crewName}</div>
        <div><span class="detail-label">场景：</span>${rental.sceneName}</div>
        <div><span class="detail-label">联系人：</span>${rental.contactName}</div>
        <div><span class="detail-label">电话：</span>${rental.contactPhone}</div>
        <div><span class="detail-label">开始日期：</span>${rental.startDate}</div>
        <div><span class="detail-label">结束日期：</span>${rental.endDate}</div>
      </div>
    </div>

    <div class="detail-section">
      <h3>租赁道具</h3>
      <table class="detail-table">
        <thead>
          <tr>
            <th>道具名称</th>
            <th>数量</th>
            <th>日租金</th>
            <th>租期(天)</th>
            <th>租金小计</th>
            <th>押金</th>
            ${isReturned ? '<th>损耗</th><th>赔付</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${rental.items
            .map(
              (item) => `
            <tr>
              <td>${item.propName}</td>
              <td>${item.quantity}</td>
              <td>${money(item.dailyRate)}</td>
              <td>${item.days}</td>
              <td>${money(item.rentAmount)}</td>
              <td>${money(item.depositAmount)}</td>
              ${isReturned ? `<td>${damageLabels[item.damageLevel] || '无损'}</td><td>${money(item.compensationAmount)}</td>` : ''}
            </tr>
          `
            )
            .join('')}
        </tbody>
      </table>
    </div>

    <div class="detail-section">
      <div class="section-header">
        <h3>附加费用</h3>
        <button type="button" class="secondary-action" id="appendExtraFeeBtn">+ 追加费用</button>
      </div>
      ${
        extraFees.length
          ? `
        <table class="detail-table">
          <thead>
            <tr>
              <th>费用名称</th>
              <th>金额</th>
              <th>添加时间</th>
            </tr>
          </thead>
          <tbody>
            ${extraFees
              .map(
                (fee) => `
              <tr>
                <td>${fee.name}</td>
                <td>${money(fee.amount)}</td>
                <td>${new Date(fee.createdAt).toLocaleString('zh-CN')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
        <div class="detail-total">
          <span>附加费用合计：<strong class="money">${money(rental.extraFeesTotal)}</strong></span>
        </div>
      `
          : '<div class="empty">暂无附加费用</div>'
      }
      <div id="appendExtraFeeForm" class="append-fee-form" style="display: none;">
        <div class="extra-fee-row">
          <input type="text" class="fee-name" placeholder="费用名称（如：运输费）" />
          <input type="number" class="fee-amount" placeholder="金额" min="0" />
          <button type="button" class="primary-action" id="confirmAppendFeeBtn">确认添加</button>
          <button type="button" class="secondary-action" id="cancelAppendFeeBtn">取消</button>
        </div>
      </div>
    </div>

    <div class="detail-section">
      <h3>费用合计</h3>
      <div class="fee-breakdown">
        <div><span>租金合计：</span><span class="money">${money(rental.rentTotal)}</span></div>
        <div><span>附加费用合计：</span><span class="money">${money(rental.extraFeesTotal || 0)}</span></div>
        <div class="grand-total"><span>订单总计：</span><strong class="money">${money(rental.grandTotal || rental.rentTotal)}</strong></div>
        <div><span>押金合计：</span><span class="money">${money(rental.depositTotal)}</span></div>
        ${isReturned ? `<div><span>赔付合计：</span><span class="money">${money(rental.compensationTotal)}</span></div>` : ''}
      </div>
    </div>

    ${
      rental.note
        ? `
    <div class="detail-section">
      <h3>备注</h3>
      <p>${rental.note}</p>
    </div>
    `
        : ''
    }
  `;

  document.querySelector('#rentalDetailBody').innerHTML = detailHtml;
  document.querySelector('#rentalDetailModal').classList.add('active');

  document.querySelector('#printRentalBtn').onclick = () => printRental(rentalId);

  const appendBtn = document.querySelector('#appendExtraFeeBtn');
  if (appendBtn) {
    appendBtn.onclick = () => {
      document.querySelector('#appendExtraFeeForm').style.display = 'block';
    };
  }

  const cancelBtn = document.querySelector('#cancelAppendFeeBtn');
  if (cancelBtn) {
    cancelBtn.onclick = () => {
      document.querySelector('#appendExtraFeeForm').style.display = 'none';
    };
  }

  const confirmBtn = document.querySelector('#confirmAppendFeeBtn');
  if (confirmBtn) {
    confirmBtn.onclick = async () => {
      const name = document.querySelector('#appendExtraFeeForm .fee-name').value.trim();
      const amount = Number(document.querySelector('#appendExtraFeeForm .fee-amount').value) || 0;

      if (!name) {
        toast('请输入费用名称');
        return;
      }
      if (amount <= 0) {
        toast('请输入有效金额');
        return;
      }

      try {
        await api.addExtraFee(rentalId, [{ name, amount }]);
        toast('附加费用已追加');
        await loadData();
        showRentalDetail(rentalId);
      } catch (error) {
        toast(error.message);
      }
    };
  }
}

function closeRentalDetail() {
  document.querySelector('#rentalDetailModal').classList.remove('active');
}

function printRental(rentalId) {
  const rental = state.rentals.find((r) => r.id === rentalId);
  if (!rental) return;

  const isReturned = rental.status === 'returned';
  const extraFees = rental.extraFees || [];

  document.querySelector('#printMeta').innerHTML = `
    <div><span>订单号：</span><strong>${rental.orderNo}</strong></div>
    <div><span>开单日期：</span>${new Date(rental.createdAt).toLocaleDateString('zh-CN')}</div>
    <div><span>剧组：</span>${rental.crewName}</div>
    <div><span>场景：</span>${rental.sceneName}</div>
    <div><span>联系人：</span>${rental.contactName}</div>
    <div><span>电话：</span>${rental.contactPhone}</div>
    <div><span>租期：</span>${rental.startDate} 至 ${rental.endDate}</div>
  `;

  let itemsHtml = `
    <table class="print-table">
      <thead>
        <tr>
          <th>道具名称</th>
          <th>数量</th>
          <th>日租金</th>
          <th>租期(天)</th>
          <th>租金小计</th>
          <th>押金</th>
        </tr>
      </thead>
      <tbody>
        ${rental.items
          .map(
            (item) => `
          <tr>
            <td>${item.propName}</td>
            <td>${item.quantity}</td>
            <td>${money(item.dailyRate)}</td>
            <td>${item.days}</td>
            <td>${money(item.rentAmount)}</td>
            <td>${money(item.depositAmount)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
  `;

  let extraFeesHtml = '';
  if (extraFees.length) {
    extraFeesHtml = `
      <div class="print-section">
        <h3>附加费用</h3>
        <table class="print-table">
          <thead>
            <tr>
              <th>费用名称</th>
              <th>金额</th>
            </tr>
          </thead>
          <tbody>
            ${extraFees
              .map(
                (fee) => `
              <tr>
                <td>${fee.name}</td>
                <td>${money(fee.amount)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  const totalHtml = `
    <div class="print-summary">
      <div><span>租金合计：</span><span class="money">${money(rental.rentTotal)}</span></div>
      ${extraFees.length ? `<div><span>附加费用合计：</span><span class="money">${money(rental.extraFeesTotal)}</span></div>` : ''}
      <div class="grand-total"><span>订单总计：</span><strong class="money">${money(rental.grandTotal || rental.rentTotal)}</strong></div>
      <div><span>押金合计：</span><span class="money">${money(rental.depositTotal)}</span></div>
    </div>
  `;

  document.querySelector('#printContent').innerHTML = itemsHtml + extraFeesHtml + totalHtml;
  document.querySelector('#printDate').textContent = `打印日期：${new Date().toLocaleString('zh-CN')}`;

  const printView = document.querySelector('#printView');
  printView.classList.add('active');
  window.print();
  printView.classList.remove('active');
}

function bindModalEvents() {
  document.querySelector('#closeModalBtn').addEventListener('click', closeRentalDetail);
  document.querySelector('#rentalDetailModal').addEventListener('click', (event) => {
    if (event.target.id === 'rentalDetailModal') {
      closeRentalDetail();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeRentalDetail();
    }
  });
}

function bindForms() {
  document.querySelector('#refreshBtn').addEventListener('click', loadData);
  document.querySelector('#propForm').addEventListener('submit', (event) => {
    handlePropSubmit(event).catch((error) => toast(error.message));
  });
  document.querySelector('#rentalForm').addEventListener('submit', (event) => {
    handleRentalSubmit(event).catch((error) => toast(error.message));
  });
}

bindNavigation();
bindExtraFeesEvents();
bindModalEvents();
bindForms();
loadData().catch((error) => toast(error.message));
