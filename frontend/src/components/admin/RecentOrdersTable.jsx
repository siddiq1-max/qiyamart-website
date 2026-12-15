import React from 'react';

const RecentOrdersTable = () => {
  const dummyOrders = [
    { id: '#QM-1092', customer: 'Habeebu Rahman', items: 3, total: '₹1,250', status: 'DELIVERED', date: 'Today' },
    { id: '#QM-1091', customer: 'Anas K.', items: 1, total: '₹450', status: 'PENDING', date: 'Today' },
    { id: '#QM-1090', customer: 'Fayiz Ahmed', items: 5, total: '₹2,890', status: 'CONFIRMED', date: 'Yesterday' },
  ];

  return (
    <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold text-gray-800">Recent Orders</h3>
          <p className="text-xs text-gray-500 mt-0.5">Latest transactions across Qiyam Mart</p>
        </div>
        <button className="text-xs font-semibold text-emerald-500 hover:text-emerald-600 transition">
          View All Orders →
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
              <th className="pb-3 px-2">Order ID</th>
              <th className="pb-3 px-2">Customer</th>
              <th className="pb-3 px-2">Items</th>
              <th className="pb-3 px-2">Total</th>
              <th className="pb-3 px-2">Status</th>
              <th className="pb-3 px-2">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50 text-xs">
            {dummyOrders.map((order) => (
              <tr key={order.id} className="hover:bg-gray-50/50 transition-colors">
                <td className="py-3.5 px-2 font-bold text-gray-800">{order.id}</td>
                <td className="py-3.5 px-2 font-medium text-gray-700">{order.customer}</td>
                <td className="py-3.5 px-2 text-gray-500">{order.items} items</td>
                <td className="py-3.5 px-2 font-bold text-gray-800">{order.total}</td>
                <td className="py-3.5 px-2">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider ${
                    order.status === 'DELIVERED' 
                      ? 'bg-emerald-50 text-emerald-600' 
                      : order.status === 'PENDING'
                      ? 'bg-amber-50 text-amber-600'
                      : 'bg-blue-50 text-blue-600'
                  }`}>
                    {order.status}
                  </span>
                </td>
                <td className="py-3.5 px-2 text-gray-400">{order.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RecentOrdersTable;